'use strict';

const CATEGORY_HEADERS = Object.freeze({
  studentOrders: ['订单编号', '学生编号', '学生姓名', '年级', '教师编号', '教师姓名', '科目', '课时类型', '订单状态', '预约时间', '完成时间', '课时包编号', '课时包总课时', '剩余课时', '回执编号', '回执状态', '课程时长(分钟)', '回放链接', '操作记录数', '操作记录JSON', '回执详情JSON'],
  teacherOrders: ['订单编号', '教师编号', '教师姓名', '学生编号', '学生姓名', '年级', '科目', '课时类型', '订单状态', '预约时间', '完成时间', '课时包编号', '课时包总课时', '剩余课时', '回执编号', '回执状态', '课程时长(分钟)', '回放链接', '操作记录数', '操作记录JSON', '回执详情JSON'],
  studentCourses: ['课程编号', '学生编号', '学生姓名', '年级', '教师编号', '教师姓名', '科目', '课时类型', '课程状态', '预约时间', '完成时间', '课程时长(分钟)', '回执编号', '知识点/课程信息', '课堂反馈', '学生表现', '课后作业', '回放链接', '课时包编号', '操作记录JSON', '回执详情JSON'],
  teacherCourses: ['课程编号', '教师编号', '教师姓名', '学生编号', '学生姓名', '年级', '科目', '课时类型', '课程状态', '预约时间', '完成时间', '课程时长(分钟)', '知识点/课程信息', '课堂反馈', '学生表现', '课后作业', '回放链接', '课时包编号', '操作记录JSON', '回执详情JSON']
});

const SHEET_NAMES = Object.freeze({
  studentOrders: '学生订单',
  teacherOrders: '教师订单',
  studentCourses: '学生课程',
  teacherCourses: '教师课程'
});

function safeCell(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  return /^[\s]*[=+@\-]/.test(text) ? `'${text}` : text;
}

function formatTime(value) {
  if (value === null || value === undefined || value === '') return '';
  if (typeof value === 'number' && Number.isFinite(value)) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? String(value) : date.toISOString();
  }
  return String(value);
}

function mapDataCenterExportRows(category, rows) {
  if (!CATEGORY_HEADERS[category]) throw new Error('不支持的数据中心导出分类');
  return (Array.isArray(rows) ? rows : []).map(row => {
    const receipt = row.receipt || {};
    const history = JSON.stringify(Array.isArray(row.operationHistory) ? row.operationHistory : []);
    const receiptJson = JSON.stringify(receipt);
    const order = [
      row.bookingId, row.studentId, row.studentName, row.studentGrade,
      row.teacherId, row.teacherName, row.subject, row.quotaType, row.status,
      formatTime(row.scheduledAt), formatTime(row.completedAt), row.packageId,
      row.packageTotalLessons, row.packageRemainingLessons, row.receiptId,
      receipt.status, receipt.durationMinutes, receipt.replayUrl,
      row.operationCount, history, receiptJson
    ];
    if (category === 'studentOrders') return order.map(safeCell);
    if (category === 'teacherOrders') {
      return [
        order[0], order[4], order[5], order[1], order[2], order[3],
        ...order.slice(6)
      ].map(safeCell);
    }
    const course = [
      row.bookingId, row.studentId, row.studentName, row.studentGrade,
      row.teacherId, row.teacherName, row.subject, row.quotaType, row.status,
      formatTime(row.scheduledAt), formatTime(row.completedAt),
      receipt.durationMinutes, row.receiptId, receipt.classInfo, receipt.classFeedback,
      receipt.studentPerformance, receipt.homework, receipt.replayUrl,
      row.packageId, history, receiptJson
    ];
    if (category === 'studentCourses') return course.map(safeCell);
    return [
      course[0], course[4], course[5], course[1], course[2], course[3],
      ...course.slice(6)
    ].map(safeCell);
  });
}

function createDataCenterWorkbookBuffer(category, rows, XLSX) {
  const headers = CATEGORY_HEADERS[category];
  if (!headers) throw new Error('不支持的数据中心导出分类');
  if (!XLSX || !XLSX.utils || typeof XLSX.write !== 'function') {
    throw new Error('XLSX导出组件未正确加载');
  }
  const data = mapDataCenterExportRows(category, rows);
  const worksheet = XLSX.utils.aoa_to_sheet([headers, ...data]);
  worksheet['!cols'] = headers.map(header => ({
    wch: Math.max(12, Math.min(36, String(header).length * 2 + 4))
  }));
  if (data.length) {
    const lastColumn = XLSX.utils.encode_col(headers.length - 1);
    worksheet['!autofilter'] = { ref: `A1:${lastColumn}${data.length + 1}` };
  }
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, SHEET_NAMES[category]);
  return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx', cellDates: false });
}


const OPERATION_LOG_HEADERS = Object.freeze([
  '记录编号', '操作对象类型', '操作对象编号', '操作人', '操作人角色',
  '操作时间', '操作类型', '变更前内容', '变更后内容'
]);

function createOperationLogWorkbookBuffer(rows, XLSX) {
  if (!XLSX || !XLSX.utils || typeof XLSX.write !== 'function') {
    throw new Error('XLSX导出组件未正确加载');
  }
  const data = (Array.isArray(rows) ? rows : []).map(row => [
    row.logId, row.targetType, row.targetId, row.actorName, row.actorRole,
    formatTime(row.createdAt), row.action,
    JSON.stringify(row.beforeSummary || null),
    JSON.stringify(row.afterSummary || null)
  ].map(safeCell));
  const worksheet = XLSX.utils.aoa_to_sheet([OPERATION_LOG_HEADERS, ...data]);
  worksheet['!cols'] = OPERATION_LOG_HEADERS.map(header => ({
    wch: Math.max(12, Math.min(36, String(header).length * 2 + 4))
  }));
  if (data.length) {
    const lastColumn = XLSX.utils.encode_col(OPERATION_LOG_HEADERS.length - 1);
    worksheet['!autofilter'] = { ref: `A1:${lastColumn}${data.length + 1}` };
  }
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, '操作记录');
  return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx', cellDates: false });
}

module.exports = {
  OPERATION_LOG_HEADERS,
  createOperationLogWorkbookBuffer,
  CATEGORY_HEADERS,
  SHEET_NAMES,
  safeCell,
  mapDataCenterExportRows,
  createDataCenterWorkbookBuffer
};
