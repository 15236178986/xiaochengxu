const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createWorkbookBuffer } = require('../cloudfunctions/admin/exportXlsx');

let XLSX;
try {
  XLSX = require(require.resolve('xlsx', { paths: [path.join(__dirname, '../cloudfunctions/admin')] }));
} catch (_) {
  // Local source review can run without installing the Cloud Function's production dependencies.
}

test('generated XLSX is a readable workbook with Chinese headers and course rows', { skip: !XLSX }, () => {
  const buffer = createWorkbookBuffer([{
    _id: 'booking-xlsx-1', type: 'formal', lessonTag: 'formal', status: 'completed',
    studentName: '测试学员', teacherName: '测试教师', subject: '数学',
    scheduledAt: '2026-12-28T09:00:00.000Z', durationHours: 1,
    packageId: 'package-1', lessonLog: { replayLink: '' }
  }], XLSX);
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  assert.deepEqual(workbook.SheetNames, ['课程记录']);
  const rows = XLSX.utils.sheet_to_json(workbook.Sheets['课程记录'], { header: 1 });
  assert.equal(rows[0][0], '订单ID');
  assert.equal(rows[0][4], '学员');
  assert.equal(rows[1][0], 'booking-xlsx-1');
  assert.equal(rows[1][4], '测试学员');
});


test('XLSX preserves special characters and keeps formula-like user text as plain strings', { skip: !XLSX }, () => {
  const teacherName = '老师 =HYPERLINK("https://example.invalid")';
  const studentName = '张三, "小明"\n第二行 😀';
  const subject = '数学\t英语';
  const buffer = createWorkbookBuffer([{
    _id: 'special-char-booking',
    studentName,
    teacherName,
    subject,
    durationHours: 1
  }], XLSX);
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const sheet = workbook.Sheets['课程记录'];
  assert.equal(sheet.E2.v, studentName);
  assert.equal(sheet.F2.v, teacherName);
  assert.equal(sheet.G2.v, subject);
  assert.equal(sheet.F2.t, 's');
  assert.equal(sheet.F2.f, undefined, 'formula-like names must not become executable spreadsheet formulas');
});

test('XLSX round-trips a large course export without dropping the final row', { skip: !XLSX }, () => {
  const count = 20000;
  const bookings = Array.from({ length: count }, (_, index) => ({
    _id: `large-booking-${index + 1}`,
    studentName: `学员${index + 1}`,
    teacherName: '教师甲',
    subject: '数学',
    durationHours: 1
  }));
  const buffer = createWorkbookBuffer(bookings, XLSX);
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const rows = XLSX.utils.sheet_to_json(workbook.Sheets['课程记录'], { header: 1 });
  assert.equal(rows.length, count + 1);
  assert.equal(rows[1][0], 'large-booking-1');
  assert.equal(rows[count][0], `large-booking-${count}`);
});
