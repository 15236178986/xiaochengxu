const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

function loadStudentHandler(db, openid) {
  const originalLoad = Module._load;
  const cloud = {
    DYNAMIC_CURRENT_ENV: 'test-env',
    init() {},
    database() { return db; },
    getWXContext() { return { OPENID: openid }; }
  };
  Module._load = function(request, parent, isMain) {
    if (request === 'wx-server-sdk') return cloud;
    return originalLoad.call(this, request, parent, isMain);
  };
  try {
    const modulePath = require.resolve('../cloudfunctions/student/index');
    delete require.cache[modulePath];
    return require(modulePath);
  } finally {
    Module._load = originalLoad;
  }
}

function createDb() {
  const student = {
    _id: 'student-1',
    _openid: 'student-openid',
    role: 'student',
    trialUsedCount: 1,
    trialQuota: 2,
    managementGiftQuota: 1,
    isDemo: false,
    dataOrigin: 'real'
  };
  const teacherUser = {
    _id: 'teacher-user-1',
    role: 'teacher',
    teacherId: 'teacher-1',
    isDemo: false,
    dataOrigin: 'real'
  };
  const teacher = {
    _id: 'teacher-1',
    userId: 'teacher-user-1',
    name: '教师甲',
    auditStatus: 'approved',
    isDemo: false,
    dataOrigin: 'real',
    isBlacklisted: false,
    dispatchPaused: false,
    subjects: ['数学'],
    photoUrl: 'cloud://env/main.jpg',
    portfolioImages: [{ id: 'img-1', url: 'cloud://env/main.jpg', sortOrder: 0 }],
    portfolioVideos: [
      { id: 'video-1', url: 'cloud://env/video-1.mp4', title: '第一课', sortOrder: 0 },
      { id: 'video-2', url: 'https://cdn.example/video-2.mp4', title: '第二课', sortOrder: 1 }
    ],
    internalGrade: 'S',
    internalScore: 100,
    teacherGiftQuota: 88,
    violations: [{ type: 'private' }]
  };
  const users = [student, teacherUser];
  const teachers = [teacher];
  const packages = [{ _id: 'pkg-1', studentId: student._id, teacherId: teacher._id, status: 'active', isDemo: false, dataOrigin: 'real' }];

  function makeQuery(rows) {
    let criteria = null;
    let offset = 0;
    let pageSize = 100;
    return {
      where(value) { criteria = value; return this; },
      skip(value) { offset = value; return this; },
      limit(value) { pageSize = value; return this; },
      async get() {
        const filtered = criteria
          ? rows.filter(row => Object.entries(criteria).every(([key, value]) => row[key] === value))
          : rows;
        return { data: filtered.slice(offset, offset + pageSize) };
      }
    };
  }

  const db = {
    command: {},
    collection(name) {
      if (name === 'users') {
        const query=makeQuery(users);
        return Object.assign(query,{doc(id) { return { async get() { return { data: users.find(user => user._id === id) || null }; } }; }});
      }
      if (name === 'teachers') {
        const query=makeQuery(teachers);
        return Object.assign(query,{doc(id) { return { async get() { return { data: id === teacher._id ? teacher : null }; } }; }});
      }
      if (name === 'packages') {
        return makeQuery(packages);
      }
      throw new Error('unexpected collection: ' + name);
    }
  };
  return { db, teacher };
}

test('student getTeacherDetail returns the public multi-video portfolio and strips internal teacher fields', async () => {
  const fixture = createDb();
  const handler = loadStudentHandler(fixture.db, 'student-openid');
  const result = await handler.main({ action: 'getTeacherDetail', teacherId: 'teacher-1' });

  assert.equal(result.ok, true, result.message);
  assert.deepEqual(result.teacher.portfolioVideos.map(video => video.id), ['video-1', 'video-2']);
  assert.equal(result.teacher.portfolioImages.length, 1);
  assert.equal(result.activePackages.length, 1);
  assert.equal(result.quota.trialQuota, 2);
  assert.equal('internalGrade' in result.teacher, false);
  assert.equal('internalScore' in result.teacher, false);
  assert.equal('teacherGiftQuota' in result.teacher, false);
  assert.equal('violations' in result.teacher, false);
});
