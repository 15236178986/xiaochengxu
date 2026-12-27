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
