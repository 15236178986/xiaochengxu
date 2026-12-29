'use strict';

const h = require('./helpers');
const { fetchAllRecords, loadDataCenterSnapshot } = require('./dataCenterRepository');
const {
  CATEGORIES,
  buildDataCenterRows,
  buildDataCenterSummary,
  buildCategoryStats,
  buildStudentRows,
  buildTeacherRows,
  filterRealRecords
} = require('./dataCenter');
const { createDataCenterWorkbookBuffer, createOperationLogWorkbookBuffer } = require('./dataCenterExport');

const INVENTORY_COLLECTIONS = [
  'accounts', 'students', 'teachers', 'lessonPackages',
  'bookings', 'receipts', 'complaints', 'inviteCodes'
];

function paginate(rows, page, pageSize) {
  const safePage = Math.max(1, Math.floor(Number(page) || 1));
  const safeSize = Math.min(100, Math.max(1, Math.floor(Number(pageSize) || 20)));
  const start = (safePage - 1) * safeSize;
  return {
    page: safePage,
    pageSize: safeSize,
    total: rows.length,
    totalPages: Math.ceil(rows.length / safeSize),
    rows: rows.slice(start, start + safeSize)
  };
}

function buildOperationLogRows(snapshot, query = '') {
  const needle = String(query || '').trim().toLocaleLowerCase();
  return filterRealRecords(snapshot.operationHistory)
    .filter(row => {
      if (!needle) return true;
      return [
        row.logId, row.actorId, row.actorName, row.actorRole,
        row.action, row.targetType, row.targetId,
        JSON.stringify(row.beforeSummary || null),
        JSON.stringify(row.afterSummary || null)
      ].some(value => String(value || '').toLocaleLowerCase().includes(needle));
    })
    .slice()
    .sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0))
    .map(row => ({
      logId: row.logId || row._id || '',
      actorId: row.actorId || '',
      actorName: row.actorName || '',
      actorRole: row.actorRole || '',
      action: row.action || '',
      targetType: row.targetType || '',
      targetId: row.targetId || '',
      beforeSummary: row.beforeSummary || null,
      afterSummary: row.afterSummary || null,
      createdAt: row.createdAt || null
    }));
}

function createDataServiceHandler({ cloud, db, XLSX }) {
  if (!cloud || !db) throw new Error('dataService requires CloudBase cloud and database instances');

  return async function handleDataService(event = {}) {
    try {
      const caller = await h.resolveCallerContext(cloud, db, event);
      h.assertRealAdmin(caller);
      if (!h.isAccountLoginAllowed(caller)) {
        const error = new Error('管理员账号当前不可用');
        error.code = 'ACCOUNT_DISABLED';
        throw error;
      }

      const action = String(event.action || '');
      if (action === 'getOverview') {
        const dataMode = h.normalizeDataMode(event.dataMode, caller);
        const snapshot = await loadDataCenterSnapshot(db, { dataMode });
        const summary = buildDataCenterSummary(Object.assign({}, snapshot, { dataMode }));
        return {
          ok: true,
          dataMode: 'real',
          summary,
          categoryStats: buildCategoryStats(Object.assign({}, snapshot, { dataMode })),
          pendingComplaints: summary.pendingComplaintCount || 0
        };
      }

      if (action === 'getDataCenter') {
        const pageType = String(event.pageType || 'studentOrders');
        if (!CATEGORIES[pageType]) return { ok: false, code: 'INVALID_CATEGORY', message: '无效的数据分类' };
        const snapshot = await loadDataCenterSnapshot(db);
        const result = buildDataCenterRows(Object.assign({}, snapshot, {
          category: pageType,
          query: event.query || '',
          page: event.page,
          pageSize: event.pageSize
        }));
        return {
          ok: true,
          dataMode: 'real',
          pageType,
          summary: buildDataCenterSummary(snapshot),
          categoryStats: buildCategoryStats(snapshot),
          studentRows: buildStudentRows(snapshot),
          teacherRows: buildTeacherRows(snapshot),
          rows: result.rows,
          page: result.page,
          pageSize: result.pageSize,
          total: result.total,
          totalPages: result.totalPages
        };
      }

      if (action === 'getBookingDetail') {
        const bookingId = String(event.bookingId || '').trim();
        if (!bookingId) return { ok: false, code: 'BOOKING_ID_REQUIRED', message: '缺少约课记录编号' };
        const snapshot = await loadDataCenterSnapshot(db);
        const booking = filterRealRecords(snapshot.bookings).find(row => row.bookingId === bookingId);
        if (!booking) return { ok: false, code: 'NOT_FOUND', message: '未找到真实业务约课记录' };
        const category = booking.studentId ? 'studentOrders' : 'teacherOrders';
        const result = buildDataCenterRows(Object.assign({}, snapshot, {
          category,
          query: bookingId,
          page: 1,
          pageSize: 100
        }));
        const data = result.rows.find(row => row.bookingId === bookingId);
        return data
          ? { ok: true, dataMode: 'real', data }
          : { ok: false, code: 'NOT_FOUND', message: '未找到约课记录详情' };
      }

      if (action === 'getStudentPanelData') {
        const studentId = String(event.studentId || '').trim();
        if (!studentId) return { ok: false, code: 'STUDENT_ID_REQUIRED', message: '缺少学生编号' };
        const snapshot = await loadDataCenterSnapshot(db);
        const student = filterRealRecords(snapshot.students).find(row => row.studentId === studentId);
        if (!student) return { ok: false, code: 'NOT_FOUND', message: '未找到真实学员档案' };
        const summary = buildStudentRows(snapshot).find(row => row.studentId === studentId);
        const bookings = filterRealRecords(snapshot.bookings).filter(row => row.studentId === studentId);
        const packages = filterRealRecords(snapshot.packages).filter(row => row.studentId === studentId);
        const complaints = filterRealRecords(snapshot.complaints).filter(row => row.studentId === studentId);
        return {
          ok: true,
          dataMode: 'real',
          student: summary,
          profile: {
            studentId: student.studentId,
            accountId: student.accountId || '',
            name: student.name || '',
            gradeLevel: student.gradeLevel || '',
            school: student.school || '',
            phone: student.phone || '',
            subjects: Array.isArray(student.subjects) ? student.subjects : [],
            status: student.status || ''
          },
          bookings,
          packages,
          complaints
        };
      }

      if (action === 'listOperationLogs') {
        const snapshot = await loadDataCenterSnapshot(db);
        const result = paginate(buildOperationLogRows(snapshot, event.query), event.page, event.pageSize);
        return Object.assign({ ok: true, dataMode: 'real' }, result, { data: result.rows });
      }

      if (action === 'scanUnclassified') {
        const results = await Promise.all(INVENTORY_COLLECTIONS.map(async collectionName => {
          const rows = await fetchAllRecords(db, collectionName);
          return [collectionName, {
            total: rows.length,
            missingDataMode: rows.filter(row => row.dataMode !== 'demo' && row.dataMode !== 'real').length,
            missingSoftDeleteFlag: rows.filter(row => typeof row.isDeleted !== 'boolean').length
          }];
        }));
        return { ok: true, dryRun: true, scope: 'read-only inventory', summary: Object.fromEntries(results) };
      }

      if (action === 'exportDataCenterXlsx') {
        const pageType = String(event.pageType || '');
        if (!CATEGORIES[pageType]) return { ok: false, code: 'INVALID_CATEGORY', message: '无效的数据导出分类' };
        if (!XLSX) return { ok: false, code: 'XLSX_UNAVAILABLE', message: 'Excel导出组件未加载' };
        const snapshot = await loadDataCenterSnapshot(db);
        const first = buildDataCenterRows(Object.assign({}, snapshot, {
          category: pageType, query: event.query || '', page: 1, pageSize: 100
        }));
        const rows = first.rows.slice();
        for (let page = 2; page <= first.totalPages; page += 1) {
          const next = buildDataCenterRows(Object.assign({}, snapshot, {
            category: pageType, query: event.query || '', page, pageSize: 100
          }));
          rows.push(...next.rows);
        }
        const buffer = createDataCenterWorkbookBuffer(pageType, rows, XLSX);
        const stamp = new Date().toISOString().replace(/[:.]/g, '-');
        const cloudPath = `exports/data-center/${pageType}-${stamp}.xlsx`;
        const uploaded = await cloud.uploadFile({ cloudPath, fileContent: buffer });
        if (!uploaded || !uploaded.fileID) {
          return { ok: false, code: 'UPLOAD_FAILED', message: 'Excel已生成，但文件上传未返回fileID' };
        }
        return { ok: true, dataMode: 'real', fileID: uploaded.fileID, fileName: `${pageType}-${stamp}.xlsx`, rowCount: rows.length };
      }


      if (action === 'exportOperationLogsXlsx') {
        if (!XLSX) return { ok: false, code: 'XLSX_UNAVAILABLE', message: 'Excel导出组件未加载' };
        const snapshot = await loadDataCenterSnapshot(db);
        const logs = buildOperationLogRows(snapshot, event.query);
        const buffer = createOperationLogWorkbookBuffer(logs, XLSX);
        const stamp = new Date().toISOString().replace(/[:.]/g, '-');
        const cloudPath = `exports/operation-logs/operation-logs-${stamp}.xlsx`;
        const uploaded = await cloud.uploadFile({ cloudPath, fileContent: buffer });
        if (!uploaded || !uploaded.fileID) {
          return { ok: false, code: 'UPLOAD_FAILED', message: '操作记录Excel已生成，但文件上传未返回fileID' };
        }
        return { ok: true, dataMode: 'real', fileID: uploaded.fileID, fileName: `operation-logs-${stamp}.xlsx`, rowCount: logs.length };
      }

      return { ok: false, code: 'UNKNOWN_ACTION', message: `未知操作：${action}` };
    } catch (error) {
      return {
        ok: false,
        code: error.code || 'INTERNAL_ERROR',
        message: error.message || '数据服务发生未知错误'
      };
    }
  };
}

module.exports = {
  createDataServiceHandler,
  buildOperationLogRows,
  paginate
};
