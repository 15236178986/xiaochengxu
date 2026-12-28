const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '../cloudfunctions');

test('admin lesson mutations pass the selected mode into the transaction layer', () => {
  const source = fs.readFileSync(path.join(root, 'admin/index.js'), 'utf8');
  assert.match(source, /lessonFlow\.review\([\s\S]*nowIso, dataMode\)/);
  assert.match(source, /lessonFlow\.recall\([\s\S]*nowIso, dataMode\)/);
  assert.match(source, /lessonFlow\.voidLesson\([\s\S]*event\.restoreFormalCredit, dataMode\)/);
  assert.match(source, /lessonFlow\.correctCompleted\([\s\S]*nowIso,dataMode\)/);
});

test('admin demo lesson review, recall, void and correction are no longer blocked by the demo write deny list', () => {
  const source = fs.readFileSync(path.join(root, 'admin/index.js'), 'utf8');
  const start = source.indexOf('demoModeRestrictedActions = new Set([');
  const end = source.indexOf(']);', start);
  assert.ok(start >= 0 && end > start, 'demo global/account restriction list exists');
  const restricted = source.slice(start, end);
  for (const action of ['generateInviteCode', 'resetUserBinding', 'updateConfig']) {
    assert.equal(restricted.includes(action), true, action + ' remains blocked in demo mode');
  }
  for (const action of ['auditTeacher', 'recordViolation', 'adjustStudentQuota', 'adjustTeacherGiftQuota', 'adjustManagementGiftQuota', 'reviewLessonLog', 'recallLessonLog', 'voidLessonLog', 'correctCompletedLesson']) {
    assert.equal(restricted.includes(action), false, action + ' is available only through mode-aware validation');
  }
});

test('admin lesson transaction guard requires explicit markers for every linked record', () => {
  const source = fs.readFileSync(path.join(root, 'admin/lessonFlow.js'), 'utf8');
  for (const field of ['booking', 'student', 'teacher', 'owner', 'pkg']) {
    assert.match(source, new RegExp('isDemoRecord\\(' + field + '\\)|isExplicitRealRecord\\(' + field + '\\)'));
  }
  assert.match(source, /pkg\.studentId !== booking\.studentId/);
  assert.match(source, /pkg\.teacherId !== booking\.teacherId/);
  assert.match(source, /owner\.teacherId !== teacher\._id/);
});

test('receipt version mode marker has explicit real and demo variants', () => {
  const source = fs.readFileSync(path.join(root, 'admin/lessonFlow.js'), 'utf8');
  assert.match(source, /function getModeMarker\(mode\)/);
  assert.match(source, /isDemo:true,dataOrigin:'demo'/);
  assert.match(source, /isDemo:false,dataOrigin:'real'/);
  assert.match(source, /\.\.\.getModeMarker\(mode\)/);
});


function buildLessonRecords({ prefix, status, type = 'formal', demo = true }) {
  const marker = demo ? { isDemo: true, dataOrigin: 'demo' } : { isDemo: false, dataOrigin: 'real' };
  const student = { _id: prefix + '-student', role: 'student', compTrialQuota: 0, compTrialQuotaHistory: [], ...marker };
  const owner = { _id: prefix + '-owner', role: 'teacher', teacherId: prefix + '-teacher', ...marker };
  const teacher = { _id: prefix + '-teacher', userId: owner._id, ...marker };
  const pkg = type === 'formal'
    ? { _id: prefix + '-package', studentId: student._id, teacherId: teacher._id, pendingLessons: 1, remainingLessons: 0, usedLessons: 0, operationHistory: [], ...marker }
    : null;
  const booking = {
    _id: prefix + '-booking', studentId: student._id, teacherId: teacher._id,
    ...(pkg ? { packageId: pkg._id } : {}), type, status,
    lessonLog: { knowledgePoints: '原知识点', replayLink: 'https://example.com/replay' },
    operationHistory: [], ...marker
  };
  return { users: [student, owner], teachers: [teacher], packages: pkg ? [pkg] : [], bookings: [booking], lesson_log_versions: [] };
}

function loadAdminLessonFlow(seed) {
  const Module = require('node:module');
  const originalLoad = Module._load;
  const collections = Object.fromEntries(Object.entries(seed).map(([name, rows]) => [name, (rows || []).map(row => JSON.parse(JSON.stringify(row)))]));
  let nextId = 1;
  const db = {
    collection(name) {
      if (!collections[name]) collections[name] = [];
      return {
        doc(id) {
          return {
            async get() {
              return { data: collections[name].find(row => row._id === id) || null };
            },
            async update({ data }) {
              const row = collections[name].find(item => item._id === id);
              if (!row) throw new Error('missing document ' + name + '/' + id);
              Object.assign(row, data || {});
            }
          };
        },
        async add({ data }) {
          const id = name + '-created-' + nextId++;
          collections[name].push({ _id: id, ...JSON.parse(JSON.stringify(data || {})) });
          return { _id: id };
        }
      };
    },
    async runTransaction(callback) {
      const snapshot = JSON.parse(JSON.stringify(collections));
      try {
        return await callback(db);
      } catch (error) {
        for (const name of Object.keys(collections)) {
          collections[name].splice(0, collections[name].length, ...snapshot[name]);
        }
        throw error;
      }
    }
  };
  const cloud = { DYNAMIC_CURRENT_ENV: 'test', init() {}, database() { return db; } };
  Module._load = function(request, parent, isMain) {
    if (request === 'wx-server-sdk') return cloud;
    return originalLoad.call(this, request, parent, isMain);
  };
  try {
    const file = require.resolve('../cloudfunctions/admin/lessonFlow');
    delete require.cache[file];
    return { flow: require(file), collections };
  } finally {
    Module._load = originalLoad;
  }
}

const ADMIN_TEST_NOW = '2026-12-28T12:00:00.000Z';

test('admin demo review and recall mutate only the demo booking and stamp mode history', async () => {
  const demo = buildLessonRecords({ prefix: 'demo-review', status: 'pending_review' });
  demo.bookings[0].reviewDeadlineAt = '2026-12-29T12:00:00.000Z';
  const real = buildLessonRecords({ prefix: 'real-review', status: 'pending_review', demo: false });
  const realBefore = JSON.parse(JSON.stringify(real.bookings[0]));
  const seed = Object.fromEntries(Object.keys(demo).map(name => [name, [...demo[name], ...(real[name] || [])]]));
  const { flow, collections } = loadAdminLessonFlow(seed);

  const reviewed = await flow.review(demo.bookings[0]._id, 'approve', '', 'admin-id', ADMIN_TEST_NOW, 'demo');
  assert.equal(reviewed.status, 'pending_parent_confirm');
  assert.equal(collections.bookings.find(row => row._id === demo.bookings[0]._id).operationHistory.at(-1).dataMode, 'demo');
  assert.deepEqual(collections.bookings.find(row => row._id === real.bookings[0]._id), realBefore);

  const recalled = await flow.recall(demo.bookings[0]._id, '核对资料后追回', 'admin-id', ADMIN_TEST_NOW, 'demo');
  assert.equal(recalled, true);
  assert.equal(collections.bookings.find(row => row._id === demo.bookings[0]._id).status, 'pending_review');
  assert.equal(collections.bookings.find(row => row._id === demo.bookings[0]._id).operationHistory.at(-1).dataMode, 'demo');
  assert.deepEqual(collections.bookings.find(row => row._id === real.bookings[0]._id), realBefore);
});

test('admin review after the 24-hour deadline auto-releases a demo receipt with a 48-hour parent window', async () => {
  const demo = buildLessonRecords({ prefix: 'demo-review-timeout', status: 'pending_review' });
  demo.bookings[0].reviewDeadlineAt = '2026-12-28T11:00:00.000Z';
  const { flow, collections } = loadAdminLessonFlow(demo);

  const result = await flow.review(demo.bookings[0]._id, 'approve', '', 'admin-id', ADMIN_TEST_NOW, 'demo');

  const booking = collections.bookings[0];
  assert.equal(result.autoReleased, true);
  assert.equal(booking.status, 'pending_parent_confirm');
  assert.equal(booking.reviewSource, 'auto');
  assert.equal(booking.parentDeadlineAt, new Date(Date.parse(ADMIN_TEST_NOW) + 172800000).toISOString());
  assert.equal(booking.operationHistory.at(-1).action, 'auto_release');
  assert.equal(booking.operationHistory.at(-1).dataMode, 'demo');
});

test('admin review rejection sends a demo receipt back for teacher revision and stamps mode', async () => {
  const demo = buildLessonRecords({ prefix: 'demo-review-reject', status: 'pending_review' });
  demo.bookings[0].reviewDeadlineAt = '2026-12-29T12:00:00.000Z';
  const { flow, collections } = loadAdminLessonFlow(demo);

  const result = await flow.review(demo.bookings[0]._id, 'reject', '请补充课堂回放说明', 'admin-id', ADMIN_TEST_NOW, 'demo');

  assert.equal(result.status, 'revision_required');
  assert.equal(collections.bookings[0].status, 'revision_required');
  assert.equal(collections.bookings[0].operationHistory.at(-1).action, 'admin_reject');
  assert.equal(collections.bookings[0].operationHistory.at(-1).dataMode, 'demo');
});

test('admin demo void restores compensation-trial quota only on the demo student', async () => {
  const demo = buildLessonRecords({ prefix: 'demo-void', status: 'pending_review', type: 'comp_trial' });
  const real = buildLessonRecords({ prefix: 'real-void', status: 'pending_review', type: 'comp_trial', demo: false });
  const realStudentBefore = JSON.parse(JSON.stringify(real.users[0]));
  const seed = Object.fromEntries(Object.keys(demo).map(name => [name, [...demo[name], ...(real[name] || [])]]));
  const { flow, collections } = loadAdminLessonFlow(seed);

  await flow.voidLesson(demo.bookings[0]._id, '示例预约误操作', 'admin-id', ADMIN_TEST_NOW, false, 'demo');

  const demoStudent = collections.users.find(row => row._id === demo.users[0]._id);
  const realStudent = collections.users.find(row => row._id === real.users[0]._id);
  const demoBooking = collections.bookings.find(row => row._id === demo.bookings[0]._id);
  assert.equal(demoStudent.compTrialQuota, 1);
  assert.equal(demoStudent.compTrialQuotaHistory.at(-1).dataMode, 'demo');
  assert.equal(demoBooking.status, 'voided');
  assert.equal(demoBooking.operationHistory.at(-1).dataMode, 'demo');
  assert.deepEqual(realStudent, realStudentBefore);
});

test('admin demo correction creates a demo replacement and version while preserving real records', async () => {
  const demo = buildLessonRecords({ prefix: 'demo-correct', status: 'completed' });
  const real = buildLessonRecords({ prefix: 'real-correct', status: 'completed', demo: false });
  const realBookingBefore = JSON.parse(JSON.stringify(real.bookings[0]));
  const realPackageBefore = JSON.parse(JSON.stringify(real.packages[0]));
  const seed = Object.fromEntries(Object.keys(demo).map(name => [name, [...demo[name], ...(real[name] || [])]]));
  const { flow, collections } = loadAdminLessonFlow(seed);

  const result = await flow.correctCompleted(
    demo.bookings[0]._id,
    { knowledgePoints: '更正后的知识点', replayLink: 'https://example.com/corrected' },
    '更正课堂记录', 'admin-id', ADMIN_TEST_NOW, 'demo'
  );

  const source = collections.bookings.find(row => row._id === demo.bookings[0]._id);
  const replacement = collections.bookings.find(row => row._id === result.replacementBookingId);
  assert.equal(source.status, 'reversed');
  assert.equal(source.operationHistory.at(-1).dataMode, 'demo');
  assert.equal(replacement.status, 'completed');
  assert.equal(replacement.isDemo, true);
  assert.equal(replacement.dataOrigin, 'demo');
  assert.equal(replacement.correctionOfBookingId, demo.bookings[0]._id);
  assert.equal(collections.lesson_log_versions.at(-1).isDemo, true);
  assert.equal(collections.lesson_log_versions.at(-1).dataOrigin, 'demo');
  assert.deepEqual(collections.bookings.find(row => row._id === real.bookings[0]._id), realBookingBefore);
  assert.deepEqual(collections.packages.find(row => row._id === real.packages[0]._id), realPackageBefore);
});

test('admin demo transaction rejects a real booking without changing it', async () => {
  const real = buildLessonRecords({ prefix: 'real-cross-mode', status: 'pending_review', demo: false });
  real.bookings[0].reviewDeadlineAt = '2026-12-29T12:00:00.000Z';
  const before = JSON.parse(JSON.stringify(real.bookings[0]));
  const { flow, collections } = loadAdminLessonFlow(real);

  await assert.rejects(
    flow.review(real.bookings[0]._id, 'approve', '', 'admin-id', ADMIN_TEST_NOW, 'demo'),
    /示例课程未明确标记为示例数据/
  );
  assert.deepEqual(collections.bookings[0], before);
});
