'use strict';

const cloud = require('wx-server-sdk');
const h = require('./helpers');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

exports.main = async (event = {}) => {
  const { action } = event;
  const caller = event.__testCaller || { role: h.ROLES.ADMIN, isRealAdmin: true, accountId: 'adm_demo_001', name: '管理员' };
  const dataMode = h.normalizeDataMode(event.dataMode, caller);

  try {
    h.assertRealAdmin(caller);

    if (action === 'getOverview') {
      const [pkgRes, bkgRes, cmpRes, logRes] = await Promise.all([
        db.collection('lessonPackages').where(h.buildDataModeQuery({}, dataMode)).get(),
        db.collection('bookings').where(h.buildDataModeQuery({}, dataMode)).get(),
        db.collection('complaints').where(h.buildDataModeQuery({}, dataMode)).get(),
        db.collection('operationHistory').where({ dataMode }).get()
      ]);
      const packages = pkgRes.data || [];
      const bookings = bkgRes.data || [];
      return {
        ok: true,
        dataMode,
        categories: {
          studentOrders: packages.length,
          teacherOrders: packages.length,
          studentCourses: bookings.length,
          teacherCourses: bookings.length
        },
        pendingComplaints: (cmpRes.data || []).filter((c) => c.status === 'pending').length,
        operationLogCount: (logRes.data || []).length
      };
    }

    if (action === 'scanUnclassified') {
      // 只读扫描存量未分类记录（上线前补标迁移盘点用，不直接改写线上数据）
      const targetCollections = ['accounts', 'teachers', 'students', 'lessonPackages', 'bookings', 'receipts', 'complaints'];
      const summary = {};
      for (const col of targetCollections) {
        const res = await db.collection(col).limit(1000).get();
        const rows = res.data || [];
        summary[col] = {
          total: rows.length,
          missingDataMode: rows.filter((r) => r.dataMode !== 'demo' && r.dataMode !== 'real').length,
          missingSoftDeleteFlag: rows.filter((r) => typeof r.isDeleted !== 'boolean').length
        };
      }
      return { ok: true, dryRun: true, summary };
    }

    if (action === 'listOperationLogs') {
      const res = await db.collection('operationHistory').where({ dataMode }).limit(200).get();
      // 独立操作记录总览不含「原因备注」列
      const logs = (res.data || []).map((row) => ({
        logId: row.logId,
        actorName: row.actorName,
        actorRole: row.actorRole,
        action: row.action,
        targetType: row.targetType,
        targetId: row.targetId,
        createdAt: row.createdAt
      }));
      return { ok: true, dataMode, data: logs };
    }

    return { ok: false, error: `未知操作: ${action}` };
  } catch (err) {
    return { ok: false, code: err.code || 'INTERNAL_ERROR', error: err.message };
  }
};
