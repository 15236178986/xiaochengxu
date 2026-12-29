const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

function validLessonLog(knowledgePoints='一次函数') {
  return {
    dateDuration: '2026-12-27 · 1小时',
    knowledgePoints,
    performanceTags: ['专注认真'],
    performanceNote: '课堂表现良好',
    weakPoints: '需要加强基础概念',
    homework: '完成课后练习',
    nextPlan: '下次复习并巩固',
    replayLink: 'https://meeting.tencent.com/dm/demo-replay'
  };
}

function makeHarness() {
  const state = {
    users: [
      { _id: 'teacher-user', _openid: 'teacher-openid', role: 'teacher', teacherId: 'teacher-1', isDemo: false, dataOrigin: 'real' },
      { _id: 'student-1', role: 'student', name: '学员甲', isDemo: false, dataOrigin: 'real' }
    ],
    teachers: [
      { _id: 'teacher-1', userId: 'teacher-user', name: '教师甲', teacherGiftQuota: 3, teacherGiftUsed: 0, teacherGiftHistory: [], isDemo: false, dataOrigin: 'real' }
    ],
    bookings: new Map(),
    versions: []
  };

  const collection = name => ({
    criteria: null,
    where(criteria) { this.criteria = criteria; return this; },
    limit() { return this; },
    async get() {
      const rows = state[name] || [];
      return { data: rows.filter(row => !this.criteria || Object.entries(this.criteria).every(([key, value]) => row[key] === value)) };
    },
    doc(id) {
      return {
        async get() {
          if (name === 'bookings') return { data: state.bookings.get(id) || null };
          return { data: (state[name] || []).find(row => row._id === id) || null };
        },
        async set({ data }) {
          if (name !== 'bookings') throw new Error('unexpected set collection: ' + name);
          if (state.bookings.has(id)) throw new Error('duplicate booking id');
          state.bookings.set(id, { _id: id, ...data });
        },
        async update({ data }) {
          const row = (state[name] || []).find(item => item._id === id);
          if (!row) throw new Error('missing row: ' + name + '/' + id);
          Object.assign(row, data);
        }
      };
    },
    async add({ data }) {
      if (name !== 'lesson_log_versions') throw new Error('unexpected add collection: ' + name);
      state.versions.push(data);
      return { _id: 'version-' + state.versions.length };
    }
  });

  const db = {
    command: {},
    collection,
    async runTransaction(callback) { return callback({ collection }); }
  };
  const cloud = { DYNAMIC_CURRENT_ENV: 'test', init() {}, database() { return db; }, getWXContext() { return { OPENID: 'teacher-openid' }; } };
  return { state, cloud };
}

async function loadTeacherFunction(cloud) {
  const originalLoad = Module._load;
  Module._load = function(request, parent, isMain) {
    if (request === 'wx-server-sdk') return cloud;
    return originalLoad.call(this, request, parent, isMain);
  };
  try {
    const file = require.resolve('../cloudfunctions/teacher/index');
    delete require.cache[file];
    return require(file);
  } finally {
    Module._load = originalLoad;
  }
}

test('repeating the same teacher-gift request does not create a duplicate booking or consume quota twice', async () => {
  const { state, cloud } = makeHarness();
  const teacher = await loadTeacherFunction(cloud);
  const event = {
    action: 'createCourtesyLesson',
    requestId: 'tg_request_0001',
    studentId: 'student-1',
    subject: '数学',
    durationHours: 1,
    scheduledAt: '2026-12-27T12:00:00.000Z',
    lessonLog: validLessonLog()
  };

  const first = await teacher.main(event);
  const second = await teacher.main(event);

  assert.equal(first.ok, true, first.message);
  assert.equal(second.ok, true, second.message);
  assert.equal(first.bookingId, 'tg_request_0001');
  assert.equal(second.bookingId, first.bookingId);
  assert.equal(state.bookings.size, 1);
  assert.equal(state.versions.length, 1);
  assert.equal(state.teachers[0].teacherGiftQuota, 2);
  assert.equal(state.teachers[0].teacherGiftUsed, 1);
  assert.equal(state.teachers[0].teacherGiftHistory.filter(item => item.action === 'consume').length, 1);
});

test('teacher-gift request id cannot be reused for a different student', async () => {
  const { state, cloud } = makeHarness();
  const teacher = await loadTeacherFunction(cloud);
  const base = {
    action: 'createCourtesyLesson',
    requestId: 'tg_request_0002',
    studentId: 'student-1',
    subject: '数学',
    durationHours: 1,
    lessonLog: validLessonLog()
  };
  const first = await teacher.main(base);
  state.users.push({ _id: 'student-2', role: 'student', name: '学员乙', isDemo: false, dataOrigin: 'real' });
  const second = await teacher.main({ ...base, studentId: 'student-2' });

  assert.equal(first.ok, true, first.message);
  assert.equal(second.ok, false);
  assert.match(second.message, /请求标识已被占用/);
  assert.equal(state.bookings.size, 1);
  assert.equal(state.teachers[0].teacherGiftQuota, 2);
});

test('teacher courtesy submission reuses a request id and disables repeat taps while saving', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const root = path.resolve(__dirname, '..');
  const js = fs.readFileSync(path.join(root, 'miniprogram/pages/teacher/bookings/index.js'), 'utf8');
  const wxml = fs.readFileSync(path.join(root, 'miniprogram/pages/teacher/bookings/index.wxml'), 'utf8');
  assert.match(js, /requestId:this\.data\.courtesyRequestId/);
  assert.match(js, /if\(this\.data\.submittingLog\)return/);
  assert.match(wxml, /loading="{{submittingLog}}"/);
  assert.match(wxml, /disabled="{{submittingLog}}"/);
});


test('voiding a teacher-gift receipt restores its quota exactly once', async () => {
  const originalLoad = Module._load;
  const state = {
    users: [
      { _id: 'student-1', role: 'student', isDemo: false, dataOrigin: 'real' },
      { _id: 'teacher-user', role: 'teacher', teacherId: 'teacher-1', isDemo: false, dataOrigin: 'real' }
    ],
    teachers: [{ _id: 'teacher-1', userId: 'teacher-user', teacherGiftQuota: 2, teacherGiftUsed: 1, teacherGiftHistory: [], isDemo: false, dataOrigin: 'real' }],
    bookings: [{ _id: 'gift-booking', studentId: 'student-1', teacherId: 'teacher-1', type: 'teacher_gift', status: 'pending_review', operationHistory: [], isDemo: false, dataOrigin: 'real' }]
  };
  const collection = name => ({
    doc(id) {
      return {
        async get() { return { data: state[name].find(row => row._id === id) || null }; },
        async update({ data }) {
          const row = state[name].find(item => item._id === id);
          if (!row) throw new Error('missing ' + name + '/' + id);
          Object.assign(row, data);
        }
      };
    }
  });
  const db = { collection, async runTransaction(callback) { return callback({ collection }); } };
  const cloud = { DYNAMIC_CURRENT_ENV: 'test', init() {}, database() { return db; } };
  let lessonFlow;
  Module._load = function(request, parent, isMain) {
    if (request === 'wx-server-sdk') return cloud;
    return originalLoad.call(this, request, parent, isMain);
  };
  try {
    const file = require.resolve('../cloudfunctions/admin/lessonFlow');
    delete require.cache[file];
    lessonFlow = require(file);
  } finally {
    Module._load = originalLoad;
  }

  const first = await lessonFlow.voidLesson('gift-booking', '教师失误，使用赠课补偿', 'admin-openid', '2026-12-27T12:00:00.000Z', false);
  assert.deepEqual(first, { formalCreditRestored: false });
  assert.equal(state.teachers[0].teacherGiftQuota, 3);
  assert.equal(state.teachers[0].teacherGiftUsed, 0);
  assert.equal(state.teachers[0].teacherGiftHistory.length, 1);
  assert.equal(state.bookings[0].status, 'voided');

  await assert.rejects(
    lessonFlow.voidLesson('gift-booking', '重复作废', 'admin-openid', '2026-12-27T12:01:00.000Z', false),
    /仅未完成回执可作废/
  );
  assert.equal(state.teachers[0].teacherGiftQuota, 3);
  assert.equal(state.teachers[0].teacherGiftUsed, 0);
  assert.equal(state.teachers[0].teacherGiftHistory.length, 1);
});

test('teacher-gift request id cannot be reused with changed lesson content for the same student', async () => {
  const { state, cloud } = makeHarness();
  const teacher = await loadTeacherFunction(cloud);
  const base = {
    action: 'createCourtesyLesson',
    requestId: 'tg_request_0003',
    studentId: 'student-1',
    subject: '数学',
    durationHours: 1,
    scheduledAt: '2026-12-27T12:00:00.000Z',
    lessonLog: { knowledgePoints: '一次函数', replayLink: 'https://example.com/replay' }
  };
  const first = await teacher.main(base);
  const second = await teacher.main({
    ...base,
    lessonLog: validLessonLog('二次函数')
  });

  assert.equal(first.ok, true, first.message);
  assert.equal(second.ok, false);
  assert.match(second.message, /请求标识已被占用/);
  assert.equal(state.bookings.size, 1);
  assert.equal(state.versions.length, 1);
  assert.equal(state.teachers[0].teacherGiftQuota, 2);
  assert.equal(state.teachers[0].teacherGiftUsed, 1);
});


test('teacher courtesy idempotency refuses to reuse an existing demo or unclassified booking id', async () => {
  const { state, cloud } = makeHarness();
  state.bookings.set('tg_request_0004', {
    _id: 'tg_request_0004',
    teacherId: 'teacher-1',
    studentId: 'student-1',
    subject: '数学',
    durationHours: 1,
    lessonLog: { knowledgePoints: '一次函数', replayLink: 'https://example.com/replay' },
    isDemo: true,
    dataOrigin: 'demo'
  });
  const teacher = await loadTeacherFunction(cloud);
  const result = await teacher.main({
    action: 'createCourtesyLesson',
    requestId: 'tg_request_0004',
    studentId: 'student-1',
    subject: '数学',
    durationHours: 1,
    lessonLog: { knowledgePoints: '一次函数', replayLink: 'https://example.com/replay' }
  });
  assert.equal(result.ok, false);
  assert.match(result.message, /其他或未分类数据模式/);
  assert.equal(state.bookings.size, 1);
  assert.equal(state.teachers[0].teacherGiftQuota, 3);
  assert.equal(state.versions.length, 0);
});


test('voiding a demo teacher-gift receipt restores only the demo teacher quota and stamps mode history', async () => {
  const originalLoad = Module._load;
  const state = {
    users: [
      { _id: 'student-demo', role: 'student', isDemo: true, dataOrigin: 'demo' },
      { _id: 'teacher-user-demo', role: 'teacher', teacherId: 'teacher-demo', isDemo: true, dataOrigin: 'demo' }
    ],
    teachers: [{ _id: 'teacher-demo', userId: 'teacher-user-demo', teacherGiftQuota: 1, teacherGiftUsed: 1, teacherGiftHistory: [], isDemo: true, dataOrigin: 'demo' }],
    bookings: [{ _id: 'gift-booking-demo', studentId: 'student-demo', teacherId: 'teacher-demo', type: 'teacher_gift', status: 'pending_review', operationHistory: [], isDemo: true, dataOrigin: 'demo' }]
  };
  const collection = name => ({
    doc(id) {
      return {
        async get() { return { data: state[name].find(row => row._id === id) || null }; },
        async update({ data }) {
          const row = state[name].find(item => item._id === id);
          if (!row) throw new Error('missing ' + name + '/' + id);
          Object.assign(row, data);
        }
      };
    }
  });
  const db = { collection, async runTransaction(callback) { return callback({ collection }); } };
  const cloud = { DYNAMIC_CURRENT_ENV: 'test', init() {}, database() { return db; } };
  let lessonFlow;
  Module._load = function(request, parent, isMain) {
    if (request === 'wx-server-sdk') return cloud;
    return originalLoad.call(this, request, parent, isMain);
  };
  try {
    const file = require.resolve('../cloudfunctions/admin/lessonFlow');
    delete require.cache[file];
    lessonFlow = require(file);
  } finally {
    Module._load = originalLoad;
  }
  const result = await lessonFlow.voidLesson('gift-booking-demo', '示例教师赠课误操作', 'admin-openid', '2026-12-28T12:00:00.000Z', false, 'demo');
  assert.deepEqual(result, { formalCreditRestored: false });
  assert.equal(state.teachers[0].teacherGiftQuota, 2);
  assert.equal(state.teachers[0].teacherGiftUsed, 0);
  assert.equal(state.teachers[0].teacherGiftHistory[0].dataMode, 'demo');
  assert.equal(state.bookings[0].status, 'voided');
  assert.equal(state.bookings[0].operationHistory[0].dataMode, 'demo');
});
