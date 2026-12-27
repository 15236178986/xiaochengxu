const test = require('node:test');
const assert = require('node:assert/strict');
const { filterExportableBookings, createWorkbookBuffer } = require('../cloudfunctions/admin/exportXlsx');

test('XLSX export excludes demo rows and records linked to demo identities or packages', () => {
  const rows = [
    { _id: 'real-1', studentId: 'real-student', teacherId: 'real-teacher', packageId: 'real-package' },
    { _id: 'demo-flag', isDemo: true },
    { _id: 'demo-user-link', studentId: 'demo-student' },
    { _id: 'demo-teacher-link', teacherId: 'demo-teacher' },
    { _id: 'demo-package-link', packageId: 'demo-package' }
  ];
  const result = filterExportableBookings(rows, {
    userIds: new Set(['demo-student']),
    teacherIds: new Set(['demo-teacher']),
    packageIds: new Set(['demo-package'])
  });
  assert.deepEqual(result.map(row => row._id), ['real-1']);
});

test('XLSX workbook factory writes the expected columns and course rows', () => {
  let capturedRows;
  let capturedSheetName;
  const fakeXlsx = {
    utils: {
      aoa_to_sheet(rows) { capturedRows = rows; return { '!cols': [] }; },
      book_new() { return { SheetNames: [], Sheets: {} }; },
      book_append_sheet(book, sheet, name) { capturedSheetName = name; book.Sheets[name] = sheet; book.SheetNames.push(name); }
    },
    write(book, options) {
      assert.equal(book.SheetNames[0], capturedSheetName);
      assert.equal(options.bookType, 'xlsx');
      assert.equal(options.type, 'buffer');
      return Buffer.from('test-xlsx-buffer');
    }
  };
  const buffer = createWorkbookBuffer([{
    _id: 'booking-1', type: 'formal', lessonTag: 'formal', status: 'completed',
    studentName: '学员甲', teacherName: '教师乙', subject: '数学', scheduledAt: '2026-12-28T09:00:00.000Z',
    durationHours: 1.5, packageId: 'pkg-1', lessonLog: { replayLink: 'https://example.com/replay' }
  }], fakeXlsx);
  assert.equal(buffer.toString(), 'test-xlsx-buffer');
  assert.equal(capturedSheetName, '课程记录');
  assert.equal(capturedRows.length, 2);
  assert.deepEqual(capturedRows[0], ['订单ID', '类型', '课程标签', '状态', '学员', '老师', '科目', '上课时间', '时长(h)', '课时包ID', '回放链接']);
  assert.equal(capturedRows[1][0], 'booking-1');
  assert.equal(capturedRows[1][8], 1.5);
});
