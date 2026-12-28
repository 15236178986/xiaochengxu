const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { filterAutoConfirmCandidates } = require('../cloudfunctions/autoConfirm/dataIsolation');

const realStudent = { _id: 'rs', role: 'student', isDemo: false, dataOrigin: 'real' };
const demoStudent = { _id: 'ds', role: 'student', isDemo: true, dataOrigin: 'demo' };
const realOwner = { _id: 'rtu', role: 'teacher', teacherId: 'rt', isDemo: false, dataOrigin: 'real' };
const demoOwner = { _id: 'dtu', role: 'teacher', teacherId: 'dt', isDemo: true, dataOrigin: 'demo' };
const realTeacher = { _id: 'rt', userId: 'rtu', isDemo: false, dataOrigin: 'real' };
const demoTeacher = { _id: 'dt', userId: 'dtu', isDemo: true, dataOrigin: 'demo' };
const realPackage = { _id: 'rp', studentId: 'rs', teacherId: 'rt', isDemo: false, dataOrigin: 'real' };
const demoPackage = { _id: 'dp', studentId: 'ds', teacherId: 'dt', isDemo: true, dataOrigin: 'demo' };

function fixtures() {
  return {
    users: [realStudent, demoStudent, realOwner, demoOwner, { _id: 'unknown-student', role: 'student' }],
    teachers: [realTeacher, demoTeacher],
    packages: [realPackage, demoPackage],
    bookings: [
      { _id: 'real-booking', studentId: 'rs', teacherId: 'rt', packageId: 'rp', type: 'formal', isDemo: false, dataOrigin: 'real' },
      { _id: 'demo-booking', studentId: 'ds', teacherId: 'dt', packageId: 'dp', type: 'formal', isDemo: true, dataOrigin: 'demo' },
      { _id: 'unknown-booking', studentId: 'unknown-student', teacherId: 'rt', type: 'trial' },
      { _id: 'real-to-demo-student', studentId: 'ds', teacherId: 'rt', type: 'trial', isDemo: false, dataOrigin: 'real' },
      { _id: 'demo-to-real-package', studentId: 'ds', teacherId: 'dt', packageId: 'rp', type: 'formal', isDemo: true, dataOrigin: 'demo' }
    ]
  };
}

test('auto-confirm candidates are partitioned by each booking record mode', () => {
  const f = fixtures();
  const result = filterAutoConfirmCandidates(f.bookings, f);
  assert.deepEqual(result.real.map(row => row._id), ['real-booking']);
  assert.deepEqual(result.demo.map(row => row._id), ['demo-booking']);
});

test('unclassified bookings never enter real or demo auto-confirm candidates', () => {
  const f = fixtures();
  const result = filterAutoConfirmCandidates([f.bookings.find(row => row._id === 'unknown-booking')], f);
  assert.deepEqual(result, { real: [], demo: [] });
});

test('auto-confirm rejects cross-mode student, teacher and package relationships', () => {
  const f = fixtures();
  const result = filterAutoConfirmCandidates(f.bookings, f);
  const accepted = [...result.real, ...result.demo].map(row => row._id);
  assert.equal(accepted.includes('real-to-demo-student'), false);
  assert.equal(accepted.includes('demo-to-real-package'), false);
});

test('demo booking with an unmarked package is excluded even when its student and teacher chain is demo', () => {
  const f = fixtures();
  const unmarkedPackage = { _id: 'unmarked-dp', studentId: 'ds', teacherId: 'dt' };
  const booking = { _id: 'demo-unmarked-package-booking', studentId: 'ds', teacherId: 'dt', packageId: 'unmarked-dp', type: 'formal', isDemo: true, dataOrigin: 'demo' };
  const result = filterAutoConfirmCandidates([booking], { ...f, packages: [unmarkedPackage] });
  assert.deepEqual(result, { real: [], demo: [] });
});

test('demo booking with an unmarked teacher profile is excluded even when the teacher account is demo', () => {
  const f = fixtures();
  const unmarkedTeacher = { _id: 'dt', userId: 'dtu' };
  const booking = { _id: 'demo-unmarked-teacher-booking', studentId: 'ds', teacherId: 'dt', type: 'trial', isDemo: true, dataOrigin: 'demo' };
  const result = filterAutoConfirmCandidates([booking], { ...f, teachers: [unmarkedTeacher], packages: [] });
  assert.deepEqual(result, { real: [], demo: [] });
});

const autoConfirmSource = fs.readFileSync(path.join(__dirname, '../cloudfunctions/autoConfirm/index.js'), 'utf8');
const autoConfirmFlowSource = fs.readFileSync(path.join(__dirname, '../cloudfunctions/autoConfirm/lessonFlow.js'), 'utf8');

test('auto-confirm runner partitions candidates and passes the resolved mode into each transition', () => {
  assert.match(autoConfirmSource, /filterAutoConfirmCandidates\(reviewRows, relatedData\)/);
  assert.match(autoConfirmSource, /filterAutoConfirmCandidates\(parentRows, relatedData\)/);
  assert.match(autoConfirmSource, /flow\.releaseExpired\(booking\._id, nowIso, mode\)/);
  assert.match(autoConfirmSource, /flow\.complete\(booking\._id, 'auto', nowIso, undefined, mode\)/);
});

test('automatic lesson transitions validate booking and all linked records against the same mode', () => {
  assert.match(autoConfirmFlowSource, /async function assertOperationalBooking\(tx, booking, mode = 'real'\)/);
  assert.match(autoConfirmFlowSource, /belongsToMode\(booking, mode\)/);
  assert.match(autoConfirmFlowSource, /belongsToMode\(student, mode\)/);
  assert.match(autoConfirmFlowSource, /belongsToMode\(owner, mode\)/);
  assert.match(autoConfirmFlowSource, /belongsToMode\(teacher, mode\)/);
  assert.match(autoConfirmFlowSource, /belongsToMode\(pkg, mode\)/);
  assert.doesNotMatch(autoConfirmFlowSource, /linkedDemoTeacher/);
});


function loadAutoConfirmFlow(seed, { failBookingUpdateOnce = false } = {}) {
  let shouldFailBookingUpdate = failBookingUpdateOnce;
  const Module = require('node:module');
  const originalLoad = Module._load;
  const collections = Object.fromEntries(Object.entries(seed).map(([name, rows]) => [name, rows.map(row => ({ ...row }))]));
  const db = {
    collection(name) {
      return {
        doc(id) {
          return {
            async get() {
              return { data: (collections[name] || []).find(row => row._id === id) || null };
            },
            async update({ data }) {
              const row = (collections[name] || []).find(item => item._id === id);
              if (!row) throw new Error('missing document ' + name + '/' + id);
              if (name === 'bookings' && id === 'db-tx' && shouldFailBookingUpdate) {
                shouldFailBookingUpdate = false;
                throw new Error('simulated booking update failure');
              }
              Object.assign(row, data || {});
            }
          };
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
    const file = require.resolve('../cloudfunctions/autoConfirm/lessonFlow');
    delete require.cache[file];
    const flow = require(file);
    return { flow, collections };
  } finally {
    Module._load = originalLoad;
  }
}

function demoFormalSeed({ unmarkedTeacher = false, unmarkedPackage = false } = {}) {
  const student = { _id: 'ds-tx', role: 'student', isDemo: true, dataOrigin: 'demo' };
  const owner = { _id: 'dtu-tx', role: 'teacher', teacherId: 'dt-tx', isDemo: true, dataOrigin: 'demo' };
  const teacher = { _id: 'dt-tx', userId: owner._id, ...(unmarkedTeacher ? {} : { isDemo: true, dataOrigin: 'demo' }) };
  const pkg = { _id: 'dp-tx', studentId: student._id, teacherId: teacher._id, pendingLessons: 1, usedLessons: 0, ...(unmarkedPackage ? {} : { isDemo: true, dataOrigin: 'demo' }) };
  const booking = {
    _id: 'db-tx', studentId: student._id, teacherId: teacher._id, packageId: pkg._id,
    type: 'formal', status: 'pending_parent_confirm',
    parentDeadlineAt: new Date(Date.now() - 60000).toISOString(),
    isDemo: true, dataOrigin: 'demo', operationHistory: []
  };
  return { users: [student, owner], teachers: [teacher], packages: [pkg], bookings: [booking] };
}

test('auto-confirm transaction refuses a demo booking with an unmarked package without changing either record', async () => {
  const seed = demoFormalSeed({ unmarkedPackage: true });
  const { flow, collections } = loadAutoConfirmFlow(seed);
  await assert.rejects(flow.complete('db-tx', 'auto', new Date().toISOString(), undefined, 'demo'), /关联课时包不存在|不属于当前数据模式/);
  assert.equal(collections.bookings[0].status, 'pending_parent_confirm');
  assert.equal(collections.packages[0].pendingLessons, 1);
  assert.equal(collections.packages[0].usedLessons, 0);
});

test('auto-confirm transaction refuses a demo booking with an unmarked teacher profile without changing records', async () => {
  const seed = demoFormalSeed({ unmarkedTeacher: true });
  const { flow, collections } = loadAutoConfirmFlow(seed);
  await assert.rejects(flow.complete('db-tx', 'auto', new Date().toISOString(), undefined, 'demo'), /教师档案不属于当前数据模式/);
  assert.equal(collections.bookings[0].status, 'pending_parent_confirm');
  assert.equal(collections.packages[0].pendingLessons, 1);
  assert.equal(collections.packages[0].usedLessons, 0);
});


test('auto-confirm demo completion updates only demo package and stamps mode on both audit histories', async () => {
  const seed = demoFormalSeed();
  const { flow, collections } = loadAutoConfirmFlow(seed);
  const now = new Date().toISOString();
  const result = await flow.complete('db-tx', 'auto', now, undefined, 'demo');
  assert.equal(result, true);
  assert.equal(collections.bookings[0].status, 'completed');
  assert.equal(collections.packages[0].pendingLessons, 0);
  assert.equal(collections.packages[0].usedLessons, 1);
  assert.equal(collections.packages[0].operationHistory.at(-1).dataMode, 'demo');
  assert.equal(collections.bookings[0].operationHistory.at(-1).dataMode, 'demo');
});

test('auto-confirm demo review timeout releases only demo booking and stamps its mode', async () => {
  const seed = demoFormalSeed();
  seed.bookings[0].status = 'pending_review';
  seed.bookings[0].reviewDeadlineAt = new Date(Date.now() - 60000).toISOString();
  const { flow, collections } = loadAutoConfirmFlow(seed);
  const now = new Date().toISOString();
  const result = await flow.releaseExpired('db-tx', now, 'demo');
  assert.equal(result, true);
  assert.equal(collections.bookings[0].status, 'pending_parent_confirm');
  assert.equal(collections.bookings[0].operationHistory.at(-1).dataMode, 'demo');
  assert.equal(collections.packages[0].pendingLessons, 1);
  assert.equal(collections.packages[0].usedLessons, 0);
});


test('demo auto-completion leaves matching real booking and package records byte-for-byte unchanged', async () => {
  const seed = demoFormalSeed();
  const realStudent = { _id: 'rs-tx', role: 'student', isDemo: false, dataOrigin: 'real' };
  const realOwner = { _id: 'rtu-tx', role: 'teacher', teacherId: 'rt-tx', isDemo: false, dataOrigin: 'real' };
  const realTeacher = { _id: 'rt-tx', userId: realOwner._id, isDemo: false, dataOrigin: 'real' };
  const realPackage = {
    _id: 'rp-tx', studentId: realStudent._id, teacherId: realTeacher._id,
    isDemo: false, dataOrigin: 'real', pendingLessons: 2, usedLessons: 4, operationHistory: []
  };
  const realBooking = {
    _id: 'rb-tx', studentId: realStudent._id, teacherId: realTeacher._id, packageId: realPackage._id,
    type: 'formal', status: 'pending_parent_confirm', isDemo: false, dataOrigin: 'real', operationHistory: []
  };
  seed.users.push(realStudent, realOwner);
  seed.teachers.push(realTeacher);
  seed.packages.push(realPackage);
  seed.bookings.push(realBooking);
  const realBookingBefore = JSON.parse(JSON.stringify(realBooking));
  const realPackageBefore = JSON.parse(JSON.stringify(realPackage));
  const { flow, collections } = loadAutoConfirmFlow(seed);

  const result = await flow.complete('db-tx', 'auto', new Date().toISOString(), undefined, 'demo');

  assert.equal(result, true);
  assert.equal(collections.bookings.find(row => row._id === 'db-tx').status, 'completed');
  assert.equal(collections.packages.find(row => row._id === 'dp-tx').usedLessons, 1);
  assert.deepEqual(collections.bookings.find(row => row._id === 'rb-tx'), realBookingBefore);
  assert.deepEqual(collections.packages.find(row => row._id === 'rp-tx'), realPackageBefore);
});

test('repeated automatic formal completion is idempotent and does not consume a second credit', async () => {
  const seed = demoFormalSeed();
  const { flow, collections } = loadAutoConfirmFlow(seed);
  const now = new Date().toISOString();

  assert.equal(await flow.complete('db-tx', 'auto', now, undefined, 'demo'), true);
  assert.equal(await flow.complete('db-tx', 'auto', now, undefined, 'demo'), false);

  assert.equal(collections.bookings[0].status, 'completed');
  assert.equal(collections.packages[0].pendingLessons, 0);
  assert.equal(collections.packages[0].usedLessons, 1);
  assert.equal(collections.bookings[0].operationHistory.filter(item => item.action === 'auto_complete').length, 1);
  assert.equal(collections.packages[0].operationHistory.filter(item => item.action === 'auto_complete_formal').length, 1);
});

test('failed automatic completion rolls back package changes and a retry consumes the credit exactly once', async () => {
  const seed = demoFormalSeed();
  const { flow, collections } = loadAutoConfirmFlow(seed, { failBookingUpdateOnce: true });
  const now = new Date().toISOString();

  await assert.rejects(
    flow.complete('db-tx', 'auto', now, undefined, 'demo'),
    /simulated booking update failure/
  );

  // The package update happened first, but the transaction failure must roll it back.
  assert.equal(collections.bookings[0].status, 'pending_parent_confirm');
  assert.equal(collections.packages[0].pendingLessons, 1);
  assert.equal(collections.packages[0].usedLessons, 0);
  assert.equal((collections.bookings[0].operationHistory || []).length, 0);
  assert.equal((collections.packages[0].operationHistory || []).length, 0);

  // The automatic retry can then complete the same unique booking once.
  assert.equal(await flow.complete('db-tx', 'auto', now, undefined, 'demo'), true);
  assert.equal(collections.bookings[0].status, 'completed');
  assert.equal(collections.packages[0].pendingLessons, 0);
  assert.equal(collections.packages[0].usedLessons, 1);
  assert.equal(collections.bookings[0].operationHistory.filter(item => item.action === 'auto_complete').length, 1);
  assert.equal(collections.packages[0].operationHistory.filter(item => item.action === 'auto_complete_formal').length, 1);
});

test('repeated automatic review release is idempotent and appends only one audit entry', async () => {
  const seed = demoFormalSeed();
  seed.bookings[0].status = 'pending_review';
  seed.bookings[0].reviewDeadlineAt = new Date(Date.now() - 60000).toISOString();
  const { flow, collections } = loadAutoConfirmFlow(seed);
  const now = new Date().toISOString();

  assert.equal(await flow.releaseExpired('db-tx', now, 'demo'), true);
  assert.equal(await flow.releaseExpired('db-tx', now, 'demo'), false);

  assert.equal(collections.bookings[0].status, 'pending_parent_confirm');
  assert.equal(collections.bookings[0].operationHistory.filter(item => item.action === 'auto_release').length, 1);
  assert.equal(collections.packages[0].pendingLessons, 1);
  assert.equal(collections.packages[0].usedLessons, 0);
});

for (const item of [
  { type: 'trial', studentFields: { trialQuota: 2, trialUsedCount: 1, trialQuotaHistory: [{ action: 'consume' }] } },
  { type: 'comp_trial', studentFields: { compTrialQuota: 2 } },
  { type: 'management_gift', studentFields: { managementGiftQuota: 2 } },
  { type: 'teacher_gift', teacherFields: { teacherGiftQuota: 2, teacherGiftUsed: 1, teacherGiftHistory: [{ action: 'consume' }] } }
]) {
  test('automatic completion of ' + item.type + ' changes only booking status and does not alter quota accounting', async () => {
    const seed = demoFormalSeed();
    const booking = seed.bookings[0];
    booking.type = item.type;
    delete booking.packageId;
    if (item.studentFields) Object.assign(seed.users[0], item.studentFields);
    if (item.teacherFields) Object.assign(seed.teachers[0], item.teacherFields);
    const studentBefore = JSON.parse(JSON.stringify(seed.users[0]));
    const teacherBefore = JSON.parse(JSON.stringify(seed.teachers[0]));
    const { flow, collections } = loadAutoConfirmFlow(seed);

    const result = await flow.complete('db-tx', 'auto', new Date().toISOString(), undefined, 'demo');

    assert.equal(result, true);
    assert.equal(collections.bookings[0].status, 'completed');
    assert.equal(collections.bookings[0].operationHistory.at(-1).dataMode, 'demo');
    assert.deepEqual(collections.users[0], studentBefore);
    assert.deepEqual(collections.teachers[0], teacherBefore);
    assert.equal(collections.packages[0].pendingLessons, 1);
    assert.equal(collections.packages[0].usedLessons, 0);
  });
}
