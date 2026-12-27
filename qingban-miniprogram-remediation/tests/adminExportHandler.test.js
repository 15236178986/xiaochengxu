const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const path = require('node:path');

function makeDatabase() {
  const rows = {
    users: [
      { _id: 'admin-user', _openid: 'admin-openid', role: 'admin', teacherId: 'admin-teacher', isDemo: false, dataOrigin: 'real' },
      { _id: 'student-1', role: 'student', name: '真实学员', isDemo: false, dataOrigin: 'real' },
      { _id: 'teacher-user', role: 'teacher', teacherId: 'teacher-1', isDemo: false, dataOrigin: 'real' }
    ],
    teachers: [
      { _id: 'admin-teacher', userId: 'admin-user', name: '管理员关联档案', isDemo: false, dataOrigin: 'real' },
      { _id: 'teacher-1', userId: 'teacher-user', name: '真实教师', isDemo: false, dataOrigin: 'real' }
    ],
    packages: [
      { _id: 'admin-package', studentId: 'student-1', teacherId: 'admin-teacher', isDemo: false, dataOrigin: 'real' },
      { _id: 'real-package', studentId: 'student-1', teacherId: 'teacher-1', isDemo: false, dataOrigin: 'real' }
    ],
    bookings: [
      { _id: 'admin-booking', studentId: 'student-1', teacherId: 'admin-teacher', packageId: 'admin-package', subject: '数学', status: 'completed', scheduledAt: '2026-12-20T09:00:00.000Z', type: 'formal', isDemo: false, dataOrigin: 'real' },
      { _id: 'real-booking', studentId: 'student-1', teacherId: 'teacher-1', studentName: '真实学员', teacherName: '真实教师', packageId: 'real-package', subject: '数学', status: 'completed', scheduledAt: '2026-12-20T10:00:00.000Z', type: 'formal', isDemo: false, dataOrigin: 'real' },
      { _id: 'demo-booking', studentId: 'student-1', teacherId: 'teacher-1', packageId: 'real-package', subject: '数学', status: 'completed', scheduledAt: '2026-12-20T11:00:00.000Z', type: 'formal', isDemo: true, dataOrigin: 'demo' },
      { _id: 'wrong-subject', studentId: 'student-1', teacherId: 'teacher-1', packageId: 'real-package', subject: '英语', status: 'completed', scheduledAt: '2026-12-20T12:00:00.000Z', type: 'formal', isDemo: false, dataOrigin: 'real' }
    ],
    teacher_internal: [],
    invite_codes: []
  };

  const collection = name => {
    let criteria = null;
    let offset = 0;
    let pageSize = 100;
    return {
      where(value) { criteria = value; return this; },
      limit(value) { pageSize = value; return this; },
      skip(value) { offset = value; return this; },
      async get() {
        const selected = (rows[name] || []).filter(row => !criteria || Object.entries(criteria).every(([key, value]) => row[key] === value));
        return { data: selected.slice(offset, offset + pageSize) };
      },
      doc() { return { async get() { return { data: {} }; } }; }
    };
  };
  return { command: {}, collection };
}

test('admin XLSX handler uploads a real workbook using filters and excludes admin-linked and demo bookings', async () => {
  const originalLoad = Module._load;
  const db = makeDatabase();
  let uploaded;
  const cloud = {
    DYNAMIC_CURRENT_ENV: 'test',
    init() {},
    database() { return db; },
    getWXContext() { return { OPENID: 'admin-openid' }; },
    async uploadFile(args) { uploaded = args; return { fileID: 'cloud://test/export.xlsx' }; }
  };
  let admin;
  Module._load = function(request, parent, isMain) {
    if (request === 'wx-server-sdk') return cloud;
    return originalLoad.call(this, request, parent, isMain);
  };
  try {
    const file = require.resolve('../cloudfunctions/admin/index');
    delete require.cache[file];
    admin = require(file);
  } finally {
    Module._load = originalLoad;
  }

  const result = await admin.main({
    action: 'exportXlsx',
    subject: '数学',
    status: 'completed',
    startDate: '2026-12-01',
    endDate: '2026-12-31'
  });

  assert.equal(result.ok, true, result.message);
  assert.equal(result.count, 1);
  assert.equal(result.fileID, 'cloud://test/export.xlsx');
  assert.ok(uploaded.fileContent && uploaded.fileContent.length > 0);
  assert.match(uploaded.cloudPath, /\.xlsx$/);

  const XLSX = require(require.resolve('xlsx', { paths: [path.join(__dirname, '../cloudfunctions/admin')] }));
  const workbook = XLSX.read(uploaded.fileContent, { type: 'buffer' });
  const rows = XLSX.utils.sheet_to_json(workbook.Sheets['课程记录'], { header: 1 });
  assert.equal(rows.length, 2);
  assert.equal(rows[1][0], 'real-booking');
  assert.equal(rows[1][4], '真实学员');
  assert.equal(rows[1][5], '真实教师');
});
