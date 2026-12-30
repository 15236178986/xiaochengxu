'use strict';

const cloud = require('wx-server-sdk');
const h = require('./helpers');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

const MIGRATABLE_COLLECTIONS = ['accounts', 'teachers', 'students', 'lessonPackages', 'bookings', 'receipts', 'complaints', 'compensationRequests', 'inviteCodes'];
const MODULE_LABEL_MAP = {
  accounts: '账号资料',
  teachers: '老师资料',
  students: '学生资料',
  lessonPackages: '课程订单',
  bookings: '课程记录',
  receipts: '课堂回执',
  complaints: '投诉建议',
  compensationRequests: '补偿申请',
  inviteCodes: '邀请码'
};

function inferPool(doc) {
  if (doc && doc.classificationPool && Object.values(h.CLASSIFICATION_POOLS).includes(doc.classificationPool)) {
    return doc.classificationPool;
  }
  if (doc && doc.isArchived) return h.CLASSIFICATION_POOLS.ARCHIVED;
  if (doc && doc.dataMode === 'demo') return h.CLASSIFICATION_POOLS.DEMO;
  if (doc && doc.dataMode === 'real') return h.CLASSIFICATION_POOLS.REAL;
  return h.CLASSIFICATION_POOLS.UNCLASSIFIED;
}

function formatPoolRecord(col, doc) {
  const pool = inferPool(doc);
  const title = doc.name || doc.subject || doc.title || doc.code || doc.packageId || doc.bookingId || doc.receiptId || doc.complaintId || doc.requestId || doc.accountId || doc._id;
  const summary = doc.reason || doc.issueDescription || doc.school || doc.preferredTime || doc.note || (doc.status ? '状态：' + doc.status : '');
  return {
    recordId: doc._id,
    docId: doc._id,
    collection: col,
    module: MODULE_LABEL_MAP[col] || col,
    title: String(title || ''),
    summary: String(summary || ''),
    classificationPool: pool,
    dataMode: doc.dataMode || (pool === 'real' || pool === 'demo' ? pool : 'unclassified'),
    isArchived: Boolean(doc.isArchived || pool === 'archived'),
    updatedAt: doc.updatedAt || doc.createdAt || 0
  };
}

async function findRecordAcrossCollections(docId) {
  for (const col of MIGRATABLE_COLLECTIONS) {
    try {
      const res = await db.collection(col).doc(docId).get();
      if (res && res.data && res.data.isDeleted !== true) {
        return { collection: col, doc: res.data };
      }
    } catch (e) {
      // not in this collection
    }
  }
  return null;
}

exports.main = async (event = {}) => {
  const { action } = event;
  const caller = await h.resolveCallerContext(cloud, db, event);
  const dataMode = h.normalizeDataMode(event.dataMode, caller);

  try {
    h.assertRealAdmin(caller);

    if (action === 'getOverview') {
      const [tchRes, pkgRes, bkgRes, cmpRes, compRes, logRes] = await Promise.all([
        db.collection('teachers').where(h.buildDataModeQuery({}, dataMode)).get(),
        db.collection('lessonPackages').where(h.buildDataModeQuery({}, dataMode)).get(),
        db.collection('bookings').where(h.buildDataModeQuery({}, dataMode)).get(),
        db.collection('complaints').where(h.buildDataModeQuery({}, dataMode)).get(),
        db.collection('compensationRequests').where(h.buildDataModeQuery({}, dataMode)).get(),
        db.collection('operationHistory').where({ dataMode }).get()
      ]);
      const teachers = tchRes.data || [];
      const packages = pkgRes.data || [];
      const bookings = bkgRes.data || [];
      const activeTeachers = teachers.filter((t) => t.status !== 'pending_review').length;
      const pendingReviewTeachers = teachers.filter((t) => t.status === 'pending_review' || t.reviewStatus === 'pending').length;
      const pendingComplaints = (cmpRes.data || []).filter((c) => c.status === 'pending').length;
      const pendingCompensations = (compRes.data || []).filter((c) => c.status === h.COMPENSATION_STATUS.PENDING).length;
      const unclassifiedCount = [...teachers, ...packages, ...bookings].filter((r) => inferPool(r) === h.CLASSIFICATION_POOLS.UNCLASSIFIED).length;

      return {
        ok: true,
        dataMode,
        categories: {
          studentOrders: packages.length,
          teacherOrders: packages.length,
          studentCourses: bookings.length,
          teacherCourses: bookings.length
        },
        activeTeachers,
        pendingReviewTeachers,
        pendingComplaints,
        pendingCompensations,
        unclassifiedCount,
        operationLogCount: (logRes.data || []).length
      };
    }

    if (action === 'listPoolRecords') {
      const pool = String(event.pool || 'all').trim();
      const all = [];
      const counts = { real: 0, demo: 0, unclassified: 0, archived: 0 };
      for (const col of MIGRATABLE_COLLECTIONS) {
        const res = await db.collection(col).limit(500).get();
        for (const doc of (res.data || [])) {
          if (doc.isDeleted === true) continue;
          const item = formatPoolRecord(col, doc);
          if (counts[item.classificationPool] !== undefined) counts[item.classificationPool] += 1;
          all.push(item);
        }
      }
      const filtered = pool === 'all' ? all : all.filter((r) => r.classificationPool === pool);
      return { ok: true, dataMode, data: filtered, counts };
    }

    if (action === 'deletePoolRecord') {
      const docId = String(event.docId || event.recordId || '').trim();
      let collection = String(event.collection || '').trim();
      let doc = null;
      if (!docId) return { ok: false, error: '缺少记录编号' };
      if (collection && MIGRATABLE_COLLECTIONS.includes(collection)) {
        const res = await db.collection(collection).doc(docId).get();
        doc = res && res.data;
      } else {
        const found = await findRecordAcrossCollections(docId);
        if (found) { collection = found.collection; doc = found.doc; }
      }
      if (!doc) return { ok: false, error: '未找到目标记录' };
      await db.collection(collection).doc(docId).update({ data: { isDeleted: true, deletedAt: Date.now() } });
      await db.collection('operationHistory').add({
        data: h.buildOperationLog({
          actor: caller,
          action: 'record_pool_delete',
          targetType: collection,
          targetId: docId,
          dataMode,
          before: { isDeleted: false },
          after: { isDeleted: true },
          undoable: true
        })
      });
      return { ok: true, data: { collection, docId, isDeleted: true } };
    }

    if (action === 'listCompensationRequests') {
      const extra = event.status ? { status: event.status } : {};
      const res = await db.collection('compensationRequests').where(h.buildDataModeQuery(extra, dataMode)).get();
      return { ok: true, dataMode, data: res.data || [] };
    }

    if (action === 'approveCompensationRequest') {
      const requestId = String(event.requestId || '').trim();
      const res = await db.collection('compensationRequests').where(h.buildDataModeQuery({ requestId }, dataMode)).limit(1).get();
      if (!res.data || res.data.length === 0) return { ok: false, error: '未找到补课申请' };
      const reqDoc = res.data[0];
      if (reqDoc.status !== h.COMPENSATION_STATUS.PENDING) {
        return { ok: false, error: '该补课申请已处理' };
      }
      const now = Date.now();
      const hours = Number(reqDoc.hours || 0);
      const stuRes = await db.collection('students').where(h.buildDataModeQuery({ studentId: reqDoc.studentId }, dataMode)).limit(1).get();
      let nextCredits = hours;
      if (stuRes.data && stuRes.data.length > 0) {
        const stu = stuRes.data[0];
        nextCredits = Number(stu.compensationCredits || 0) + hours;
        await db.collection('students').doc(stu._id).update({ data: { compensationCredits: nextCredits, updatedAt: now } });
      }
      // Sync visible giftCredits on the student's active lesson package (prefer matching teacher if present)
      let updatedPackageId = '';
      let nextGiftCredits = null;
      const pkgRes = await db.collection('lessonPackages').where(h.buildDataModeQuery({ studentId: reqDoc.studentId, status: h.PACKAGE_STATUS.ACTIVE }, dataMode)).get();
      const pkgs = (pkgRes.data || []).filter((p) => !p.frozen);
      const targetPkg = pkgs.find((p) => p.teacherId === reqDoc.teacherId) || pkgs[0];
      if (targetPkg && targetPkg._id) {
        nextGiftCredits = Number(targetPkg.giftCredits || 0) + hours;
        updatedPackageId = targetPkg.packageId || '';
        await db.collection('lessonPackages').doc(targetPkg._id).update({ data: { giftCredits: nextGiftCredits, updatedAt: now } });
      }
      await db.collection('compensationRequests').doc(reqDoc._id).update({
        data: { status: h.COMPENSATION_STATUS.APPROVED, approvedAt: now, updatedAt: now }
      });
      await db.collection('operationHistory').add({
        data: h.buildOperationLog({
          actor: caller,
          action: 'compensation_approve',
          targetType: 'compensationRequest',
          targetId: requestId,
          dataMode,
          before: { status: reqDoc.status },
          after: { status: h.COMPENSATION_STATUS.APPROVED, grantedTo: reqDoc.studentId, compensationCredits: nextCredits, updatedPackageId, giftCredits: nextGiftCredits }
        })
      });
      return { ok: true, data: { requestId, status: h.COMPENSATION_STATUS.APPROVED, studentId: reqDoc.studentId, compensationCredits: nextCredits, updatedPackageId, giftCredits: nextGiftCredits } };
    }

    if (action === 'rejectCompensationRequest') {
      const requestId = String(event.requestId || '').trim();
      const rejectReason = String(event.reason || '').trim();
      if (!rejectReason) return { ok: false, error: '驳回时请填写原因' };
      const res = await db.collection('compensationRequests').where(h.buildDataModeQuery({ requestId }, dataMode)).limit(1).get();
      if (!res.data || res.data.length === 0) return { ok: false, error: '未找到补课申请' };
      const reqDoc = res.data[0];
      if (reqDoc.status !== h.COMPENSATION_STATUS.PENDING) {
        return { ok: false, error: '该补课申请已处理' };
      }
      await db.collection('compensationRequests').doc(reqDoc._id).update({
        data: { status: h.COMPENSATION_STATUS.REJECTED, rejectReason, updatedAt: Date.now() }
      });
      await db.collection('operationHistory').add({
        data: h.buildOperationLog({
          actor: caller,
          action: 'compensation_reject',
          targetType: 'compensationRequest',
          targetId: requestId,
          dataMode,
          before: { status: reqDoc.status },
          after: { status: h.COMPENSATION_STATUS.REJECTED, rejectReason }
        })
      });
      return { ok: true, data: { requestId, status: h.COMPENSATION_STATUS.REJECTED, rejectReason } };
    }

    if (action === 'migrateRecordPool') {
      let collection = String(event.collection || '').trim();
      const docId = String(event.docId || event.recordId || '').trim();
      const toPool = String(event.toPool || event.targetPool || '').trim();
      if (!docId) return { ok: false, error: '缺少记录编号' };
      if (!Object.values(h.CLASSIFICATION_POOLS).includes(toPool)) {
        return { ok: false, error: '目标分类无效' };
      }
      let doc = null;
      if (collection && MIGRATABLE_COLLECTIONS.includes(collection)) {
        const res = await db.collection(collection).doc(docId).get();
        doc = res && res.data;
      } else if (!collection) {
        const found = await findRecordAcrossCollections(docId);
        if (found) { collection = found.collection; doc = found.doc; }
      } else {
        return { ok: false, error: '不支持的分类迁移集合' };
      }
      if (!doc) return { ok: false, error: '未找到目标记录' };
      const fromPool = inferPool(doc);
      if (!h.canTransitionPool(fromPool, toPool)) {
        return { ok: false, error: `无需从「${h.POOL_LABELS[fromPool] || fromPool}」移至「${h.POOL_LABELS[toPool] || toPool}」` };
      }
      const patch = {
        classificationPool: toPool,
        isArchived: toPool === h.CLASSIFICATION_POOLS.ARCHIVED,
        updatedAt: Date.now()
      };
      if (toPool === h.CLASSIFICATION_POOLS.REAL || toPool === h.CLASSIFICATION_POOLS.DEMO) {
        patch.dataMode = toPool;
      }
      await db.collection(collection).doc(docId).update({ data: patch });
      await db.collection('operationHistory').add({
        data: h.buildOperationLog({
          actor: caller,
          action: 'record_pool_migrate',
          targetType: collection,
          targetId: docId,
          dataMode: toPool === 'real' || toPool === 'demo' ? toPool : dataMode,
          before: { classificationPool: fromPool, dataMode: doc.dataMode || null, isArchived: Boolean(doc.isArchived) },
          after: { classificationPool: toPool, dataMode: patch.dataMode || doc.dataMode || null, isArchived: patch.isArchived },
          undoable: true
        })
      });
      return { ok: true, data: { collection, docId, fromPool, toPool } };
    }

    if (action === 'scanUnclassified') {
      const summary = {};
      for (const col of MIGRATABLE_COLLECTIONS) {
        const res = await db.collection(col).limit(1000).get();
        const rows = res.data || [];
        summary[col] = {
          total: rows.length,
          missingDataMode: rows.filter((r) => r.dataMode !== 'demo' && r.dataMode !== 'real').length,
          missingSoftDeleteFlag: rows.filter((r) => typeof r.isDeleted !== 'boolean').length,
          archivedCount: rows.filter((r) => r.classificationPool === h.CLASSIFICATION_POOLS.ARCHIVED || r.isArchived === true).length
        };
      }
      return { ok: true, dryRun: true, summary };
    }

    if (action === 'listOperationLogs') {
      const filter = event.actionFilter ? { dataMode, action: event.actionFilter } : { dataMode };
      const res = await db.collection('operationHistory').where(filter).limit(200).get();
      const logs = (res.data || []).map((row) => ({
        logId: row.logId,
        actorName: row.actorName,
        actorRole: row.actorRole,
        action: row.action,
        targetType: row.targetType,
        targetId: row.targetId,
        beforeSummary: row.beforeSummary || null,
        afterSummary: row.afterSummary || null,
        changeDiff: row.changeDiff || h.buildChangeDiff(row.beforeSummary, row.afterSummary),
        undoable: Boolean(row.undoable && !row.undone),
        undone: Boolean(row.undone),
        createdAt: row.createdAt
      }));
      return { ok: true, dataMode, data: logs };
    }

    if (action === 'undoOperation') {
      const logId = String(event.logId || '').trim();
      const logRes = await db.collection('operationHistory').where({ logId }).limit(1).get();
      if (!logRes.data || logRes.data.length === 0) return { ok: false, error: '未找到操作记录' };
      const logDoc = logRes.data[0];
      if (!logDoc.undoable || logDoc.undone) return { ok: false, error: '该操作不可撤销或已撤销' };
      const before = logDoc.beforeSummary || {};
      const collectionMap = {
        account: 'accounts',
        teacher: 'teachers',
        student: 'students',
        lessonPackage: 'lessonPackages',
        complaint: 'complaints',
        compensationRequest: 'compensationRequests',
        inviteCode: 'inviteCodes'
      };
      const colName = collectionMap[logDoc.targetType] || (MIGRATABLE_COLLECTIONS.includes(logDoc.targetType) ? logDoc.targetType : '');
      if (colName && Object.keys(before).length > 0) {
        const idFieldMap = {
          accounts: 'accountId',
          teachers: 'teacherId',
          students: 'studentId',
          lessonPackages: 'packageId',
          complaints: 'complaintId',
          compensationRequests: 'requestId',
          inviteCodes: 'code'
        };
        const idField = idFieldMap[colName];
        const isMappedEntity = Boolean(collectionMap[logDoc.targetType]);
        if (isMappedEntity && idField) {
          const targetRes = await db.collection(colName).where({ [idField]: logDoc.targetId }).limit(1).get();
          if (targetRes.data && targetRes.data.length > 0) {
            await db.collection(colName).doc(targetRes.data[0]._id).update({ data: Object.assign({}, before, { updatedAt: Date.now() }) });
          }
        } else {
          await db.collection(colName).doc(logDoc.targetId).update({ data: Object.assign({}, before, { updatedAt: Date.now() }) });
        }
      }
      await db.collection('operationHistory').doc(logDoc._id).update({ data: { undone: true, undoneAt: Date.now() } });
      await db.collection('operationHistory').add({
        data: h.buildOperationLog({
          actor: caller,
          action: 'operation_undo',
          targetType: logDoc.targetType,
          targetId: logDoc.targetId,
          dataMode,
          before: logDoc.afterSummary,
          after: before,
          undoable: false
        })
      });
      return { ok: true, data: { logId, undone: true } };
    }

    return { ok: false, error: `未知操作: ${action}` };
  } catch (err) {
    return { ok: false, code: err.code || 'INTERNAL_ERROR', error: err.message };
  }
};
