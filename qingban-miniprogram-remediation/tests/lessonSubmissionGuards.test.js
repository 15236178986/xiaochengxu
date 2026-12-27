const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const path = require('node:path');

const root = path.resolve(__dirname, '..');

function loadFlow(relativePath, records, writes) {
  const originalLoad = Module._load;
  const fakeDb = {
    runTransaction: callback => callback({
      collection(name) {
        return {
          doc(id) {
            return {
              async get() { return { data: records[name] && records[name][id] || null }; },
              async update({ data }) { writes.push({ kind: 'update', collection: name, id, data }); }
            };
          },
          async add({ data }) { writes.push({ kind: 'add', collection: name, data }); return { _id: 'version-new' }; }
        };
      }
    })
  };
  Module._load = function(request, parent, isMain) {
    if (request === 'wx-server-sdk') {
      return { DYNAMIC_CURRENT_ENV: 'test', init() {}, database: () => fakeDb };
    }
    return originalLoad.call(this, request, parent, isMain);
  };
  try {
    const resolved = path.join(root, relativePath);
    delete require.cache[resolved];
    return require(resolved);
  } finally {
    Module._load = originalLoad;
  }
}

function fixture(overrides = {}) {
  const booking = {
    _id: 'booking-1', isDemo: false, dataOrigin: 'real',
    studentId: 'student-1', teacherId: 'teacher-1', packageId: 'package-1',
    type: 'formal', status: 'confirmed', lessonLogVersion: 0,
    operationHistory: [], createdAt: '2026-12-01T00:00:00.000Z',
    ...overrides.booking
  };
  const records = {
    bookings: { 'booking-1': booking },
    users: {
      'student-1': { _id: 'student-1', role: 'student', isDemo: false, dataOrigin: 'real' },
      'teacher-user-1': { _id: 'teacher-user-1', role: 'teacher', teacherId: 'teacher-1', isDemo: false, dataOrigin: 'real' },
      ...(overrides.users || {})
    },
    teachers: {
      'teacher-1': { _id: 'teacher-1', userId: 'teacher-user-1', isDemo: false, dataOrigin: 'real' },
      ...(overrides.teachers || {})
    },
    packages: {
      'package-1': { _id: 'package-1', studentId: 'student-1', teacherId: 'teacher-1', isDemo: false, dataOrigin: 'real' },
      ...(overrides.packages || {})
    }
  };
  return { booking, records };
}

const flows = [
  'cloudfunctions/admin/lessonFlow.js',
  'cloudfunctions/teacher/lessonFlow.js',
  'cloudfunctions/student/lessonFlow.js'
];

for (const flowPath of flows) {
  test(`${flowPath} refuses receipt submission when linked student is demo`, async () => {
    const data = fixture({ users: { 'student-1': { _id: 'student-1', role: 'student', isDemo: true, dataOrigin: 'demo' } } });
    const writes = [];
    const flow = loadFlow(flowPath, data.records, writes);
    await assert.rejects(
      flow.submit('booking-1', 'teacher-1', { knowledgePoints: '函数', replayLink: 'https://example.com/replay' }, '2026-12-27T10:00:00.000Z'),
      /示例|关联学员/
    );
    assert.deepEqual(writes, []);
  });

  test(`${flowPath} refuses receipt submission when teacher account ownership mismatches`, async () => {
    const data = fixture({ users: { 'teacher-user-1': { _id: 'teacher-user-1', role: 'teacher', teacherId: 'another-teacher', isDemo: false, dataOrigin: 'real' } } });
    const writes = [];
    const flow = loadFlow(flowPath, data.records, writes);
    await assert.rejects(
      flow.submit('booking-1', 'teacher-1', { knowledgePoints: '函数', replayLink: 'https://example.com/replay' }, '2026-12-27T10:00:00.000Z'),
      /教师账号|账号关联/
    );
    assert.deepEqual(writes, []);
  });

  test(`${flowPath} refuses receipt submission when formal package ownership mismatches`, async () => {
    const data = fixture({ packages: { 'package-1': { _id: 'package-1', studentId: 'other-student', teacherId: 'teacher-1', isDemo: false, dataOrigin: 'real' } } });
    const writes = [];
    const flow = loadFlow(flowPath, data.records, writes);
    await assert.rejects(
      flow.submit('booking-1', 'teacher-1', { knowledgePoints: '函数', replayLink: 'https://example.com/replay' }, '2026-12-27T10:00:00.000Z'),
      /课时包|归属/
    );
    assert.deepEqual(writes, []);
  });
  for (const blockedStatus of ['pending_review', 'pending_parent_confirm', 'pending_confirm']) {
    test(`${flowPath} refuses duplicate receipt submission while a prior receipt is awaiting review or parent confirmation (${blockedStatus})`, async () => {
      const data = fixture({ booking: { status: blockedStatus, lessonLogVersion: 1, lessonLog: { knowledgePoints: '旧回执', replayLink: 'https://example.com/old' } } });
      const writes = [];
      const flow = loadFlow(flowPath, data.records, writes);
      await assert.rejects(
        flow.submit('booking-1', 'teacher-1', { knowledgePoints: '重复提交', replayLink: 'https://example.com/new' }, '2026-12-27T10:00:00.000Z'),
        /当前状态不允许提交回执/
      );
      assert.deepEqual(writes, []);
    });
  }

}
