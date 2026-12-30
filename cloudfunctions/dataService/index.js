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

const LOG_MODULE_MAP = {
  lessonPackage: '课程包',
  lessonPackages: '课程包',
  teacher: '老师管理',
  teachers: '老师管理',
  student: '学生管理',
  students: '学生管理',
  account: '账号管理',
  accounts: '账号管理',
  compensationRequest: '补偿审批',
  compensationRequests: '补偿审批',
  complaint: '投诉处理',
  complaints: '投诉处理',
  inviteCode: '账号管理',
  inviteCodes: '账号管理',
  booking: '数据管理',
  bookings: '数据管理',
  receipt: '数据管理',
  receipts: '数据管理',
  conversion: '老师管理',
  systemConfig: '系统配置',
  record: '数据管理'
};

const LOG_ACTION_LABEL_MAP = {
  package_create: '创建课程包',
  package_top_up: '追加课时',
  package_append_undo: '撤销追加课时',
  package_modify_remaining: '修改剩余课时',
  package_delete: '删除课程包',
  teacher_status_published: '审核老师通过',
  teacher_status_hidden: '隐藏老师',
  teacher_status_disabled: '停用老师',
  teacher_status_pending_review: '退回待审核',
  teacher_status_rejected: '驳回老师申请',
  teacher_listed_update: '调整上架状态',
  teacher_level_update: '调整老师等级',
  teacher_gift_quota_update: '调整赠课额度',
  teacher_profile_update: '更新老师资料',
  teacher_mark_converted: '标记学员已转化',
  teacher_unmark_converted: '撤销学员转化',
  teacher_delete: '删除老师',
  student_delete: '删除学生',
  account_disable: '停用账号',
  account_restore: '恢复账号',
  account_adjust_expiry: '调整账号有效期',
  account_renew: '续期账号',
  account_delete: '删除账号',
  account_restore_deleted: '恢复已删账号',
  compensation_submit: '提交补课申请',
  compensation_approve: '通过补偿申请',
  compensation_reject: '驳回补偿申请',
  compensation_withdraw: '撤回补偿申请',
  complaint_submit: '提交投诉建议',
  complaint_withdraw: '撤回投诉建议',
  complaint_handle: '处理投诉建议',
  booking_request: '发起约课申请',
  booking_accept: '接受约课申请',
  booking_decline: '婉拒约课申请',
  receipt_confirm_send: '发送课堂回执',
  receipt_confirm_normal: '确认正常回执',
  receipt_confirm_complaint: '回执发起投诉',
  invite_issue: '签发邀请码',
  invite_void_reissue: '作废重发邀请码',
  record_pool_migrate: '迁移数据归属',
  record_pool_delete: '删除数据记录',
  operation_undo: '撤销操作',
  config_update: '更新系统配置'
};

const DEFAULT_CONFIG = {
  autoConfirmHours: 48,
  cancelThresholdHours: 24,
  courtesyLimitHours: 2,
  trialCap: 6,
  wecomQrUrl: ''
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
    if (action === 'getBadges') {
      const [tchRes, bkgRes, cmpRes, compRes] = await Promise.all([
        db.collection('teachers').where(h.buildDataModeQuery({}, dataMode)).get(),
        db.collection('bookings').where(h.buildDataModeQuery({}, dataMode)).get(),
        db.collection('complaints').where(h.buildDataModeQuery({}, dataMode)).get(),
        db.collection('compensationRequests').where(h.buildDataModeQuery({}, dataMode)).get()
      ]);
      const teachers = (tchRes.data || []).filter((t) => t.isDeleted !== true);
      const bookings = (bkgRes.data || []).filter((b) => b.isDeleted !== true);
      const complaints = (cmpRes.data || []).filter((c) => c.isDeleted !== true);
      const comps = (compRes.data || []).filter((c) => c.isDeleted !== true);
      const myBookings = caller.role === h.ROLES.TEACHER
        ? bookings.filter((b) => b.teacherId === caller.accountId)
        : (caller.role === h.ROLES.STUDENT ? bookings.filter((b) => b.studentId === caller.accountId) : bookings);
      return {
        ok: true,
        dataMode,
        data: {
          pendingTeachers: teachers.filter((t) => t.status === 'pending_review' || t.reviewStatus === 'pending').length,
          anomalies: complaints.filter((c) => c.status === 'pending').length + comps.filter((c) => c.status === h.COMPENSATION_STATUS.PENDING).length,
          pendingReceipts: myBookings.filter((b) => b.status === 'confirmed').length,
          pendingBookingReqs: myBookings.filter((b) => b.status === 'pending_teacher').length,
          pendingConfirms: myBookings.filter((b) => b.status === 'receipt_sent').length
        }
      };
    }

    h.assertRealAdmin(caller);

    if (action === 'getConfig') {
      const res = await db.collection('systemConfig').where({ configKey: 'global' }).limit(1).get();
      const doc = (res.data && res.data[0]) || {};
      return {
        ok: true,
        dataMode,
        data: Object.assign({}, DEFAULT_CONFIG, {
          autoConfirmHours: Number(doc.autoConfirmHours !== undefined ? doc.autoConfirmHours : DEFAULT_CONFIG.autoConfirmHours),
          cancelThresholdHours: Number(doc.cancelThresholdHours !== undefined ? doc.cancelThresholdHours : DEFAULT_CONFIG.cancelThresholdHours),
          courtesyLimitHours: Number(doc.courtesyLimitHours !== undefined ? doc.courtesyLimitHours : DEFAULT_CONFIG.courtesyLimitHours),
          trialCap: Number(doc.trialCap !== undefined ? doc.trialCap : DEFAULT_CONFIG.trialCap),
          wecomQrUrl: String(doc.wecomQrUrl || '')
        })
      };
    }

    if (action === 'updateConfig') {
      const cfg = event.config && typeof event.config === 'object' ? event.config : event;
      const next = {
        configKey: 'global',
        autoConfirmHours: Math.max(1, Number(cfg.autoConfirmHours !== undefined ? cfg.autoConfirmHours : DEFAULT_CONFIG.autoConfirmHours)),
        cancelThresholdHours: Math.max(0, Number(cfg.cancelThresholdHours !== undefined ? cfg.cancelThresholdHours : DEFAULT_CONFIG.cancelThresholdHours)),
        courtesyLimitHours: Math.max(0, Number(cfg.courtesyLimitHours !== undefined ? cfg.courtesyLimitHours : DEFAULT_CONFIG.courtesyLimitHours)),
        trialCap: Math.max(1, Number(cfg.trialCap !== undefined ? cfg.trialCap : DEFAULT_CONFIG.trialCap)),
        wecomQrUrl: String(cfg.wecomQrUrl || '').trim(),
        updatedAt: Date.now()
      };
      if (next.wecomQrUrl && !next.wecomQrUrl.startsWith('https://')) {
        return { ok: false, error: '企微二维码链接需以 https:// 开头' };
      }
      const existing = await db.collection('systemConfig').where({ configKey: 'global' }).limit(1).get();
      const before = (existing.data && existing.data[0]) || DEFAULT_CONFIG;
      if (existing.data && existing.data.length > 0) {
        await db.collection('systemConfig').doc(existing.data[0]._id).update({ data: next });
      } else {
        await db.collection('systemConfig').add({ data: next });
      }
      await db.collection('operationHistory').add({
        data: h.buildOperationLog({
          actor: caller,
          action: 'config_update',
          targetType: 'systemConfig',
          targetId: 'global',
          dataMode,
          before: { trialCap: before.trialCap, autoConfirmHours: before.autoConfirmHours },
          after: { trialCap: next.trialCap, autoConfirmHours: next.autoConfirmHours },
          undoable: false
        })
      });
      return { ok: true, data: next };
    }

    if (action === 'getOverview') {
      const [tchRes, pkgRes, bkgRes, cmpRes, compRes, logRes] = await Promise.all([
        db.collection('teachers').where(h.buildDataModeQuery({}, dataMode)).get(),
        db.collection('lessonPackages').where(h.buildDataModeQuery({}, dataMode)).get(),
        db.collection('bookings').where(h.buildDataModeQuery({}, dataMode)).get(),
        db.collection('complaints').where(h.buildDataModeQuery({}, dataMode)).get(),
        db.collection('compensationRequests').where(h.buildDataModeQuery({}, dataMode)).get(),
        db.collection('operationHistory').where({ dataMode }).get()
      ]);
      const teachers = (tchRes.data || []).filter((t) => t.isDeleted !== true);
      const packages = (pkgRes.data || []).filter((p) => p.isDeleted !== true);
      const bookings = (bkgRes.data || []).filter((b) => b.isDeleted !== true);
      const activeTeachers = teachers.filter((t) => t.status === 'published' && t.listed !== false).length;
      const pendingReviewTeachers = teachers.filter((t) => t.status === 'pending_review' || t.reviewStatus === 'pending').length;
      const pendingComplaints = (cmpRes.data || []).filter((c) => c.isDeleted !== true && c.status === 'pending').length;
      const pendingCompensations = (compRes.data || []).filter((c) => c.isDeleted !== true && c.status === h.COMPENSATION_STATUS.PENDING).length;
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
      const moduleFilter = String(event.moduleFilter || '').trim();
      const logs = (res.data || []).map((row) => {
        const mappedModule = row.module || LOG_MODULE_MAP[row.targetType] || '数据管理';
        const actionLabel = LOG_ACTION_LABEL_MAP[row.action] || row.action || '操作';
        const diff = row.changeDiff || h.buildChangeDiff(row.beforeSummary, row.afterSummary);
        const summary = row.summary || (actionLabel + ' · ' + (row.targetId || '') + (diff && diff.length ? '（' + diff.map((d) => d.field + ':' + d.before + '→' + d.after).join('，') + '）' : ''));
        return {
          logId: row.logId,
          actorName: row.actorName,
          actorRole: row.actorRole,
          action: row.action,
          actionLabel,
          module: mappedModule,
          summary,
          targetType: row.targetType,
          targetId: row.targetId,
          beforeSummary: row.beforeSummary || null,
          afterSummary: row.afterSummary || null,
          changeDiff: diff,
          undoable: Boolean(row.undoable && !row.undone),
          undone: Boolean(row.undone),
          createdAt: row.createdAt
        };
      }).filter((l) => !moduleFilter || moduleFilter === 'all' || l.module === moduleFilter);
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
