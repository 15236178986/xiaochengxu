const test = require('node:test');
const assert = require('node:assert/strict');
const { getAllRows } = require('../cloudfunctions/admin/paginatedRows');

test('admin paginated reader returns every row across collection pages', async () => {
  const rows = Array.from({ length: 235 }, (_, index) => ({ _id: 'row-' + index }));
  const offsets = [];
  let activeOffset = 0;
  let activeLimit = 0;
  const db = {
    collection(name) {
      assert.equal(name, 'bookings');
      return {
        where(criteria) {
          assert.deepEqual(criteria, { status: 'completed' });
          return this;
        },
        skip(offset) {
          activeOffset = offset;
          offsets.push(offset);
          return this;
        },
        limit(limit) {
          activeLimit = limit;
          return this;
        },
        async get() {
          return { data: rows.slice(activeOffset, activeOffset + activeLimit) };
        }
      };
    }
  };

  const result = await getAllRows(db, 'bookings', { status: 'completed' }, 100);

  assert.equal(result.data.length, 235);
  assert.deepEqual(result.data.map(row => row._id), rows.map(row => row._id));
  assert.deepEqual(offsets, [0, 100, 200]);
});

test('admin cloud function imports and uses the paginated reader for list and export paths', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const source = fs.readFileSync(path.join(__dirname, '../cloudfunctions/admin/index.js'), 'utf8');

  assert.match(source, /const \{ getAllRows \} = require\(['"]\.\/paginatedRows['"]\)/);
  assert.match(source, /getAllRows\(db, 'users'\)/);
  assert.match(source, /getAllRows\(db, 'bookings'\)/);
  assert.match(source, /getAllRows\(db, 'lesson_log_versions', \{ bookingId: event\.bookingId \}\)/);
  assert.doesNotMatch(source, /getAllRows\(['"](?:users|teachers|teacher_internal|packages|bookings|invite_codes|lesson_log_versions)['"]/);
});

test('admin getDashboard executes with an injected database instead of failing on an undefined reader', async () => {
  const Module = require('node:module');
  const originalLoad = Module._load;
  const adminUser = { _id: 'admin-1', _openid: 'admin-openid', role: 'admin', name: '测试管理员', teacherId: 'admin-teacher', isDemo: false, dataOrigin: 'real' };
  const teacherUser = { _id: 'teacher-user-1', _openid: 'teacher-openid', role: 'teacher', teacherId: 'teacher-1', isDemo: false, dataOrigin: 'real' };
  const studentUser = { _id: 'student-1', _openid: 'student-openid', role: 'student', name: '学员甲', isDemo: false, dataOrigin: 'real' };
  const teacher = { _id: 'teacher-1', userId: 'teacher-user-1', name: '教师甲', auditStatus: 'approved', teacherGiftQuota: 7, teacherGiftHistory: [{ action: 'grant', delta: 7 }], isDemo: false, dataOrigin: 'real' };
  const adminTeacher = { _id: 'admin-teacher', userId: 'admin-1', name: '管理员关联档案', auditStatus: 'approved', isDemo: false, dataOrigin: 'real' };
  const collections = {
    users: [adminUser, teacherUser, studentUser],
    teachers: [adminTeacher, teacher],
    teacher_internal: [],
    packages: [
      { _id: 'admin-package', studentId: 'student-1', teacherId: 'admin-teacher', isDemo: false, dataOrigin: 'real' },
      { _id: 'real-package', studentId: 'student-1', teacherId: 'teacher-1', isDemo: false, dataOrigin: 'real' }
    ],
    bookings: [
      { _id: 'admin-booking', studentId: 'student-1', teacherId: 'admin-teacher', packageId: 'admin-package', type: 'formal', status: 'completed', isDemo: false, dataOrigin: 'real' },
      { _id: 'real-booking', studentId: 'student-1', teacherId: 'teacher-1', packageId: 'real-package', type: 'formal', status: 'completed', isDemo: false, dataOrigin: 'real' }
    ],
    invite_codes: []
  };
  const db = {
    command: {},
    collection(name) {
      const rows = collections[name] || [];
      return {
        where(criteria) {
          this.criteria = criteria;
          return this;
        },
        skip(offset) {
          this.offset = offset;
          return this;
        },
        limit(limit) {
          this.pageSize = limit;
          return this;
        },
        async get() {
          const filtered = this.criteria
            ? rows.filter(row => Object.entries(this.criteria).every(([key, value]) => row[key] === value))
            : rows;
          return { data: filtered.slice(this.offset || 0, (this.offset || 0) + (this.pageSize || 100)) };
        },
        doc() {
          return { async get() { return { data: {} }; } };
        }
      };
    }
  };
  const cloud = {
    DYNAMIC_CURRENT_ENV: 'test-env',
    init() {},
    database() { return db; },
    getWXContext() { return { OPENID: 'admin-openid' }; }
  };

  Module._load = function(request, parent, isMain) {
    if (request === 'wx-server-sdk') return cloud;
    return originalLoad.call(this, request, parent, isMain);
  };
  let result;
  try {
    const modulePath = require.resolve('../cloudfunctions/admin/index');
    delete require.cache[modulePath];
    const admin = require(modulePath);
    result = await admin.main({ action: 'getDashboard' });
  } finally {
    Module._load = originalLoad;
  }

  assert.equal(result.ok, true, result.message || 'admin getDashboard should complete');
  assert.equal(result.adminInfo.name, '测试管理员');
  assert.equal(result.metrics.totalBookings, 1, 'admin-linked bookings must be excluded from operational totals');
  assert.equal(result.teachers.length, 1, 'admin-linked teacher profile must be excluded from the teacher list');
  assert.equal(result.teachers[0]._id, 'teacher-1');
  assert.equal(result.bookings.length, 1);
  assert.equal(result.bookings[0]._id, 'real-booking');
  assert.equal(result.teachers[0].teacherGiftQuota, 7, 'admin teacher detail must display the quota stored on the teacher profile');
  assert.deepEqual(result.teachers[0].teacherGiftHistory, [{ action: 'grant', delta: 7 }]);
});
