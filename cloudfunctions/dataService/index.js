'use strict';

const cloud = require('wx-server-sdk');
const h = require('./helpers');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

const MIGRATABLE_COLLECTIONS = ['accounts', 'teachers', 'students', 'lessonPackages', 'bookings', 'receipts', 'complaints'];

exports.main = async (event = {}) => {
  const { action } = event;
  const caller = event.__testCaller || { role: h.ROLES.ADMIN, isRealAdmin: true, accountId: 'adm_demo_001', name: '管理员' };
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
      const unclassifiedCount = [...teachers, ...packages, ...bookings].filter((r) => r.classificationPool === h.CLASSIFICATION_POOLS.UNCLASSIFIED || (r.dataMode !== 'demo' && r.dataMode !== 'real')).length;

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
      const stuRes = await db.collection('students').where(h.buildDataModeQuery({ studentId: reqDoc.studentId }, dataMode)).limit(1).get();
      let nextCredits = Number(reqDoc.hours || 0);
      if (stuRes.data && stuRes.data.length > 0) {
        const stu = stuRes.data[0];
        nextCredits = Number(stu.compensationCredits || 0) + Number(reqDoc.hours || 0);
        await db.collection('students').doc(stu._id).update({ data: { compensationCredits: nextCredits, updatedAt: now } });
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
          after: { status: h.COMPENSATION_STATUS.APPROVED, grantedTo: reqDoc.studentId, compensationCredits: nextCredits }
        })
      });
      return { ok: true, data: { requestId, status: h.COMPENSATION_STATUS.APPROVED, studentId: reqDoc.studentId, compensationCredits: nextCredits } };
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
      const collection = String(event.collection || '').trim();
      const docId = String(event.docId || '').trim();
      const toPool = String(event.toPool || '').trim();
      if (!MIGRATABLE_COLLECTIONS.includes(collection)) {
        return { ok: false, error: '不支持的分类迁移集合' };
      }
      if (!Object.values(h.CLASSIFICATION_POOLS).includes(toPool)) {
        return { ok: false, error: '目标分类无效' };
      }
      const res = await db.collection(collection).doc(docId).get();
      const doc = res && res.data;
      if (!doc) return { ok: false, error: '未找到目标记录' };
      const fromPool = doc.classificationPool || (doc.dataMode === 'demo' ? 'demo' : doc.dataMode === 'real' ? 'real' : 'unclassified');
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
          before: { classificationPool: fromPool, dataMode: doc.dataMode || null },
          after: { classificationPool: toPool, dataMode: patch.dataMode || doc.dataMode || null },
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
        lessonPackage: 'lessonPackages'
      };
      const colName = collectionMap[logDoc.targetType] || (MIGRATABLE_COLLECTIONS.includes(logDoc.targetType) ? logDoc.targetType : '');
      if (colName && Object.keys(before).length > 0) {
        const idFieldMap = { accounts: 'accountId', teachers: 'teacherId', students: 'studentId', lessonPackages: 'packageId' };
        const idField = idFieldMap[colName];
        if (idField) {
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
