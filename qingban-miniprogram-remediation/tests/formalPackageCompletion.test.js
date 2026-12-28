const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const path = require('node:path');

const root = path.resolve(__dirname, '..');

function loadFlow(folder, records) {
  const originalLoad = Module._load;
  const fakeDb = {
    runTransaction: callback => callback({
      collection(name) {
        return {
          doc(id) {
            return {
              async get() {
                const row = records[name] && records[name][id];
                return { data: row ? { ...row } : null };
              },
              async update({ data }) {
                records[name][id] = { ...records[name][id], ...data };
              }
            };
          }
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
    const resolved = path.join(root, 'cloudfunctions', folder, 'lessonFlow.js');
    delete require.cache[resolved];
    return require(resolved);
  } finally {
    Module._load = originalLoad;
  }
}

function fixture() {
  return {
    bookings: {
      'booking-1': {
        _id: 'booking-1', isDemo: false, dataOrigin: 'real',
        studentId: 'student-1', teacherId: 'teacher-1', packageId: 'package-1',
        type: 'formal', status: 'pending_parent_confirm',
        submittedAt: '2026-12-24T00:00:00.000Z',
        parentDeadlineAt: '2026-12-28T00:00:00.000Z',
        operationHistory: []
      }
    },
    users: {
      'student-1': { _id: 'student-1', role: 'student', isDemo: false, dataOrigin: 'real' },
      'teacher-user-1': { _id: 'teacher-user-1', role: 'teacher', teacherId: 'teacher-1', isDemo: false, dataOrigin: 'real' }
    },
    teachers: {
      'teacher-1': { _id: 'teacher-1', userId: 'teacher-user-1', isDemo: false, dataOrigin: 'real' }
    },
    packages: {
      'package-1': {
        _id: 'package-1', studentId: 'student-1', teacherId: 'teacher-1',
        isDemo: false, dataOrigin: 'real',
        pendingLessons: 1, usedLessons: 2, operationHistory: []
      }
    }
  };
}

for (const item of [
  { folder: 'admin', source: 'parent', actor: 'student-1', action: 'parent_confirm_formal' },
  { folder: 'teacher', source: 'parent', actor: 'student-1', action: 'parent_confirm_formal' },
  { folder: 'student', source: 'parent', actor: 'student-1', action: 'parent_confirm_formal' },
  { folder: 'autoConfirm', source: 'auto', actor: undefined, action: 'auto_complete_formal' }
]) {
  test(item.folder + ' formal completion updates balances and appends a transactional audit record', async () => {
    const records = fixture();
    if (item.source === 'auto') records.bookings['booking-1'].parentDeadlineAt = '2026-12-26T00:00:00.000Z';
    const flow = loadFlow(item.folder, records);
    const result = await flow.complete(
      'booking-1', item.source, '2026-12-27T10:00:00.000Z', item.actor
    );

    assert.equal(result, true);
    const pkg = records.packages['package-1'];
    assert.equal(pkg.pendingLessons, 0);
    assert.equal(pkg.usedLessons, 3);
    assert.equal(pkg.operationHistory.length, 1);
    const expectedHistory = {
      action: item.action,
      bookingId: 'booking-1',
      by: item.actor || 'system',
      at: '2026-12-27T10:00:00.000Z',
      pendingBefore: 1,
      pendingAfter: 0,
      usedBefore: 2,
      usedAfter: 3
    };
    if (['admin', 'student', 'autoConfirm'].includes(item.folder)) expectedHistory.dataMode = 'real';
    assert.deepEqual(pkg.operationHistory[0], expectedHistory);
    assert.equal(records.bookings['booking-1'].status, 'completed');
  });
}

test('student cannot manually confirm a formal lesson at or after the 48-hour deadline', async () => {
  const records = fixture();
  records.bookings['booking-1'].parentDeadlineAt = '2026-12-27T10:00:00.000Z';
  const flow = loadFlow('student', records);

  await assert.rejects(
    flow.complete('booking-1', 'parent', '2026-12-27T10:00:00.000Z', 'student-1'),
    /家长确认期限已过/
  );
  assert.equal(records.packages['package-1'].pendingLessons, 1);
  assert.equal(records.packages['package-1'].usedLessons, 2);
  assert.equal(records.packages['package-1'].operationHistory.length, 0);
  assert.equal(records.bookings['booking-1'].status, 'pending_parent_confirm');
});


for (const folder of ['admin', 'teacher']) {
  test(folder + ' helper cannot manually confirm a formal lesson after the 48-hour deadline', async () => {
    const records = fixture();
    records.bookings['booking-1'].parentDeadlineAt = '2026-12-27T10:00:00.000Z';
    const flow = loadFlow(folder, records);

    await assert.rejects(
      flow.complete('booking-1', 'parent', '2026-12-27T10:00:00.000Z', 'student-1'),
      /家长确认期限已过/
    );
    assert.equal(records.packages['package-1'].pendingLessons, 1);
    assert.equal(records.packages['package-1'].usedLessons, 2);
    assert.equal(records.packages['package-1'].operationHistory.length, 0);
    assert.equal(records.bookings['booking-1'].status, 'pending_parent_confirm');
  });
}


for (const folder of ['admin', 'teacher']) {
  test(folder + ' review auto-releases a receipt when the 24-hour deadline has elapsed', async () => {
    const records = fixture();
    records.bookings['booking-1'].status = 'pending_review';
    records.bookings['booking-1'].reviewDeadlineAt = '2026-12-27T10:00:00.000Z';
    const flow = loadFlow(folder, records);

    const result = await flow.review(
      'booking-1', 'reject', 'late rejection', 'admin-1', '2026-12-27T10:00:00.000Z'
    );

    assert.equal(result.status, 'pending_parent_confirm');
    assert.equal(result.autoReleased, true);
    assert.equal(result.parentDeadlineAt, '2026-12-29T10:00:00.000Z');
    assert.equal(records.bookings['booking-1'].status, 'pending_parent_confirm');
    assert.equal(records.bookings['booking-1'].reviewSource, 'auto');
    assert.equal(records.bookings['booking-1'].parentDeadlineAt, '2026-12-29T10:00:00.000Z');
    assert.equal(records.bookings['booking-1'].operationHistory.at(-1).action, 'auto_release');
  });
}


test('admin formal void restores the reserved credit only when explicitly selected', async () => {
  const records = fixture();
  records.packages['package-1'].remainingLessons = 4;
  const flow = loadFlow('admin', records);
  const result = await flow.voidLesson(
    'booking-1', '回执错误', 'admin-1', '2026-12-27T10:00:00.000Z', true
  );

  assert.equal(result.formalCreditRestored, true);
  assert.equal(records.packages['package-1'].pendingLessons, 0);
  assert.equal(records.packages['package-1'].remainingLessons, 5);
  assert.equal(records.packages['package-1'].usedLessons, 2);
  assert.equal(records.packages['package-1'].operationHistory.at(-1).action, 'admin_void_formal');
  assert.equal(records.packages['package-1'].operationHistory.at(-1).restoreFormalCredit, true);
  assert.equal(records.bookings['booking-1'].status, 'voided');
});

test('admin formal void without restoration consumes the reserved credit', async () => {
  const records = fixture();
  records.packages['package-1'].remainingLessons = 4;
  const flow = loadFlow('admin', records);
  const result = await flow.voidLesson(
    'booking-1', '回执错误', 'admin-1', '2026-12-27T10:00:00.000Z', false
  );

  assert.equal(result.formalCreditRestored, false);
  assert.equal(records.packages['package-1'].pendingLessons, 0);
  assert.equal(records.packages['package-1'].remainingLessons, 4);
  assert.equal(records.packages['package-1'].usedLessons, 3);
  assert.equal(records.packages['package-1'].operationHistory.at(-1).restoreFormalCredit, false);
  assert.equal(records.bookings['booking-1'].status, 'voided');
});

test('admin formal void refuses to guess whether credit should be restored', async () => {
  const records = fixture();
  const flow = loadFlow('admin', records);
  await assert.rejects(
    flow.voidLesson('booking-1', '回执错误', 'admin-1', '2026-12-27T10:00:00.000Z'),
    /请明确选择是否恢复正课课时/
  );
  assert.equal(records.packages['package-1'].pendingLessons, 1);
  assert.equal(records.packages['package-1'].usedLessons, 2);
  assert.equal(records.bookings['booking-1'].status, 'pending_parent_confirm');
});

for (const item of [
  { type: 'trial', fields: { trialUsedCount: 1, trialQuota: 0, trialQuotaHistory: [] }, quota: 'trialQuota', used: 'trialUsedCount', history: 'trialQuotaHistory', action: 'admin_void_trial' },
  { type: 'comp_trial', fields: { compTrialQuota: 0, compTrialQuotaHistory: [] }, quota: 'compTrialQuota', history: 'compTrialQuotaHistory', action: 'admin_void_comp_trial' },
  { type: 'management_gift', fields: { managementGiftQuota: 0, managementGiftHistory: [] }, quota: 'managementGiftQuota', history: 'managementGiftHistory', action: 'admin_void_management_gift' },
  { type: 'teacher_gift', fields: { teacherGiftQuota: 0, teacherGiftUsed: 1, teacherGiftHistory: [] }, quota: 'teacherGiftQuota', used: 'teacherGiftUsed', history: 'teacherGiftHistory', action: 'admin_void_teacher_gift', owner: 'teacher' }
]) {
  test('admin void restores ' + item.type + ' quota and writes its audit history', async () => {
    const records = fixture();
    const booking = records.bookings['booking-1'];
    booking.type = item.type;
    booking.packageId = '';
    if (item.owner === 'teacher') Object.assign(records.teachers['teacher-1'], item.fields);
    else Object.assign(records.users['student-1'], item.fields);
    const flow = loadFlow('admin', records);
    await flow.voidLesson('booking-1', '回执错误', 'admin-1', '2026-12-27T10:00:00.000Z', false);

    const owner = item.owner === 'teacher' ? records.teachers['teacher-1'] : records.users['student-1'];
    assert.equal(owner[item.quota], 1);
    if (item.used) assert.equal(owner[item.used], 0);
    assert.equal(owner[item.history].at(-1).action, item.action);
    assert.equal(owner[item.history].at(-1).bookingId, 'booking-1');
    assert.equal(owner[item.history].at(-1).by, 'admin-1');
    assert.equal(records.bookings['booking-1'].status, 'voided');
  });
}
