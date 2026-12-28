const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

async function invokeCloudFunction(kind, event, documents) {
  const entryPath = require.resolve('../cloudfunctions/' + kind + '/index');
  const flowPath = require.resolve('../cloudfunctions/' + kind + '/lessonFlow');
  delete require.cache[entryPath];
  delete require.cache[flowPath];

  const admin = { _id: 'admin-1', _openid: 'admin-openid', role: 'admin', isDemo: false, dataOrigin: 'real' };
  const db = {
    command: { inc: value => ({ $inc: value }) },
    collection(name) {
      return {
        where() {
          return { limit() { return { get: async () => ({ data: [admin] }) }; } };
        },
        doc(id) {
          return { get: async () => ({ data: (documents[name] || {})[id] || null }) };
        }
      };
    }
  };
  const cloud = {
    DYNAMIC_CURRENT_ENV: 'test',
    init() {},
    database() { return db; },
    getWXContext() { return { OPENID: 'admin-openid' }; }
  };

  const originalLoad = Module._load;
  Module._load = function(request, parent, isMain) {
    if (request === 'wx-server-sdk') return cloud;
    return originalLoad.call(this, request, parent, isMain);
  };
  try {
    const main = require(entryPath).main;
    return await main(event);
  } finally {
    Module._load = originalLoad;
    delete require.cache[entryPath];
    delete require.cache[flowPath];
  }
}

const demoStudent = { _id: 'student-demo', role: 'student', isDemo: true, dataOrigin: 'demo' };
const realStudent = { _id: 'student-real', role: 'student', isDemo: false, dataOrigin: 'real' };
const demoTeacher = { _id: 'teacher-demo', userId: 'teacher-user-demo', isDemo: true, dataOrigin: 'demo' };
const demoTeacherOwner = { _id: 'teacher-user-demo', role: 'teacher', teacherId: 'teacher-demo', isDemo: true, dataOrigin: 'demo' };
const realTeacherOwner = { _id: 'teacher-user-real', role: 'teacher', teacherId: 'teacher-demo', isDemo: false, dataOrigin: 'real' };

test('student cloud entry accepts a demo target only for an authenticated real admin in demo mode', async () => {
  const result = await invokeCloudFunction('student', { action: 'unknown', previewStudentId: demoStudent._id, dataMode: 'demo' }, { users: { [demoStudent._id]: demoStudent } });
  assert.equal(result.message, '未知 student 操作');
});

test('student cloud entry rejects a real target when admin selects demo mode', async () => {
  const result = await invokeCloudFunction('student', { action: 'unknown', previewStudentId: realStudent._id, dataMode: 'demo' }, { users: { [realStudent._id]: realStudent } });
  assert.match(result.message, /student data mode mismatch/i);
});

test('student demo preview writes remain disabled until the full demo workflow is mode-safe', async () => {
  const result = await invokeCloudFunction('student', { action: 'createBooking', previewStudentId: demoStudent._id, dataMode: 'demo' }, { users: { [demoStudent._id]: demoStudent } });
  assert.equal(result.ok, false);
  assert.match(result.message, /不支持代提交学员操作/);
});

test('teacher cloud entry accepts demo profile and demo owner only in demo mode', async () => {
  const result = await invokeCloudFunction('teacher', { action: 'unknown', previewTeacherId: demoTeacher._id, dataMode: 'demo' }, {
    teachers: { [demoTeacher._id]: demoTeacher },
    users: { [demoTeacherOwner._id]: demoTeacherOwner }
  });
  assert.equal(result.message, '未知 teacher 操作');
});

test('teacher cloud entry rejects mixed-mode teacher profile and owner', async () => {
  const result = await invokeCloudFunction('teacher', { action: 'unknown', previewTeacherId: demoTeacher._id, dataMode: 'demo' }, {
    teachers: { [demoTeacher._id]: demoTeacher },
    users: { [realTeacherOwner._id]: realTeacherOwner }
  });
  assert.match(result.message, /teacher ownership mismatch|teacher data mode mismatch/i);
});

test('teacher demo preview writes remain disabled until all write paths are mode-safe', async () => {
  const result = await invokeCloudFunction('teacher', { action: 'updateProfile', previewTeacherId: demoTeacher._id, dataMode: 'demo' }, {
    teachers: { [demoTeacher._id]: demoTeacher },
    users: { [demoTeacherOwner._id]: demoTeacherOwner }
  });
  assert.equal(result.ok, false);
  assert.match(result.message, /仅支持查看/);
});
