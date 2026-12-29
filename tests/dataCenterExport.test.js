'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const XLSX = require('../cloudfunctions/dataService/node_modules/xlsx');
const { CATEGORY_HEADERS, createDataCenterWorkbookBuffer } = require('../cloudfunctions/dataService/dataCenterExport');

const row = {
  bookingId: 'b1',
  studentId: 's1',
  studentName: '学员甲',
  studentGrade: '高二',
  teacherId: 't1',
  teacherName: '教师甲',
  subject: '高中数学',
  quotaType: 'regular',
  status: 'completed',
  scheduledAt: 1000,
  completedAt: 2000,
  packageId: 'p1',
  packageRemainingLessons: 4,
  receiptId: 'r1',
  receipt: { receiptId: 'r1', durationMinutes: 60, replayUrl: 'https://meeting.tencent.com/replay/1' },
  operationHistory: [{ action: 'confirm' }],
  operationCount: 1
};

test('each data-center category creates a readable XLSX workbook with the correct Chinese sheet name', () => {
  for (const category of ['studentOrders', 'teacherOrders', 'studentCourses', 'teacherCourses']) {
    const buffer = createDataCenterWorkbookBuffer(category, [row], XLSX);
    assert.ok(Buffer.isBuffer(buffer));
    const workbook = XLSX.read(buffer, { type: 'buffer' });
    assert.equal(workbook.SheetNames.length, 1);
    const worksheet = workbook.Sheets[workbook.SheetNames[0]];
    const values = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
    assert.deepEqual(values[0], CATEGORY_HEADERS[category]);
    assert.equal(values.length, 2);
    assert.ok(values[1].includes('b1'));
    assert.ok(values[1].includes('r1'));
  }
});

test('XLSX export keeps formula-like user text as plain text', () => {
  const malicious = { ...row, studentName: '=HYPERLINK("https://bad.example","click")' };
  const buffer = createDataCenterWorkbookBuffer('studentOrders', [malicious], XLSX);
  const workbook = XLSX.read(buffer, { type: 'buffer', cellFormula: true });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const studentNameColumn = CATEGORY_HEADERS.studentOrders.indexOf('学生姓名');
  const cell = XLSX.utils.encode_cell({ r: 1, c: studentNameColumn });
  assert.equal(sheet[cell].f, undefined);
  assert.equal(sheet[cell].t, 's');
  assert.ok(String(sheet[cell].v).startsWith("'="));
});

test('operation log export includes before/after snapshots and excludes reason-note columns', () => {
  const { OPERATION_LOG_HEADERS, createOperationLogWorkbookBuffer } = require('../cloudfunctions/dataService/dataCenterExport');
  const buffer = createOperationLogWorkbookBuffer([{
    logId: 'l1', actorName: '管理员', actorRole: 'admin',
    action: 'package_void', targetType: 'lessonPackage', targetId: 'p1',
    beforeSummary: { remainingLessons: 4 }, afterSummary: { remainingLessons: 0 },
    createdAt: 1000
  }], XLSX);
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const values = XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], { header: 1 });
  assert.deepEqual(values[0], OPERATION_LOG_HEADERS);
  assert.ok(!OPERATION_LOG_HEADERS.includes('原因备注'));
  assert.equal(values[1][0], 'l1');
  assert.ok(String(values[1][7]).includes('remainingLessons'));
  assert.ok(String(values[1][8]).includes('remainingLessons'));
});
