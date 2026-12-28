'use strict';

const assert = require('assert');
const h = require('../cloudfunctions/common/helpers');

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL: ${name} -> ${err.message}`);
  }
}

const now = Date.parse('2026-12-28T10:00:00Z');
const adminCaller = { accountId: 'adm_1', name: '管理员', role: 'admin', isRealAdmin: true, boundDataMode: 'real' };
const studentCaller = { accountId: 'stu_1', name: '学生', role: 'student', isRealAdmin: false, boundDataMode: 'real' };
const teacherCaller = { accountId: 'tch_1', name: '老师', role: 'teacher', isRealAdmin: false, boundDataMode: 'real' };

// 1. dataMode strict isolation
test('non-admin cannot override dataMode to demo', () => {
  assert.strictEqual(h.normalizeDataMode('demo', studentCaller), 'real');
  assert.strictEqual(h.normalizeDataMode('demo', teacherCaller), 'real');
  assert.strictEqual(h.normalizeDataMode('demo', adminCaller), 'demo');
  assert.strictEqual(h.normalizeDataMode('real', adminCaller), 'real');
});

test('filterByDataMode strictly isolates demo vs real and hides soft-deleted records', () => {
  const rows = [
    { id: 1, dataMode: 'demo', isDeleted: false },
    { id: 2, dataMode: 'real', isDeleted: false },
    { id: 3, dataMode: 'demo', isDeleted: true }
  ];
  assert.deepStrictEqual(h.filterByDataMode(rows, 'demo').map((r) => r.id), [1]);
  assert.deepStrictEqual(h.filterByDataMode(rows, 'real').map((r) => r.id), [2]);
});

// 2. Admin expiry exemption & anti-lockout
test('admin account is exempt from expiry while non-admin expires', () => {
  const past = now - 5 * h.DAY_MS;
  assert.strictEqual(h.isAccountExpired({ role: 'admin', expiresAt: past }, now), false);
  assert.strictEqual(h.isAccountExpired({ role: 'teacher', expiresAt: past }, now), true);
  assert.strictEqual(h.isAccountLoginAllowed({ role: 'admin', status: 'active', expiresAt: past, isDeleted: false }, now), true);
  assert.strictEqual(h.isAccountLoginAllowed({ role: 'student', status: 'active', expiresAt: past, isDeleted: false }, now), false);
});

test('admin cannot issue/redeem role-overriding invite code to self', () => {
  assert.throws(() => h.assertCanIssueOrRedeemInvite({
    actor: adminCaller,
    targetAccountId: 'adm_1',
    targetRole: 'teacher',
    action: 'issue'
  }));
  assert.throws(() => h.assertCanIssueOrRedeemInvite({
    actor: adminCaller,
    targetRole: 'admin',
    action: 'issue'
  }));
  assert.throws(() => h.assertCanIssueOrRedeemInvite({
    actor: adminCaller,
    action: 'redeem'
  }));
  assert.strictEqual(h.assertCanIssueOrRedeemInvite({
    actor: adminCaller,
    targetAccountId: 'tch_new',
    targetRole: 'teacher',
    action: 'issue'
  }), true);
});

// 3. Deactivation cascade (freeze remaining, cancel unfinished, preserve finished + 48h auto-confirm)
test('deactivation freezes remaining packages, cancels unfinished bookings, preserves finished classes', () => {
  const res = h.buildDeactivationEffects({
    accountId: 'stu_1',
    role: 'student',
    packages: [
      { packageId: 'p1', studentId: 'stu_1', status: 'active', remainingLessons: 6, isDeleted: false },
      { packageId: 'p2', studentId: 'stu_1', status: 'closed', remainingLessons: 0, isDeleted: false }
    ],
    bookings: [
      { bookingId: 'b_unfinished', studentId: 'stu_1', status: 'confirmed', classFinished: false, isDeleted: false },
      { bookingId: 'b_pending', studentId: 'stu_1', status: 'pending_teacher', classFinished: false, isDeleted: false },
      { bookingId: 'b_finished', studentId: 'stu_1', status: 'receipt_sent', classFinished: true, isDeleted: false }
    ],
    nowMs: now
  });
  assert.deepStrictEqual(res.frozenPackageIds, ['p1']);
  assert.deepStrictEqual(res.cancelledBookingIds.sort(), ['b_pending', 'b_unfinished']);
  assert.deepStrictEqual(res.preservedFinishedBookingIds, ['b_finished']);
});

// 4. Single active package enforcement & synced totalLessons + initialLessons snapshot
test('single active package enforced per (studentId, teacherId, subject)', () => {
  const pkgs = [
    { packageId: 'p1', studentId: 'stu_1', teacherId: 'tch_1', subject: '高中数学', status: 'active', dataMode: 'demo', isDeleted: false }
  ];
  assert.strictEqual(h.hasActivePackage(pkgs, 'stu_1', 'tch_1', '高中数学', 'demo'), true);
  assert.strictEqual(h.hasActivePackage(pkgs, 'stu_1', 'tch_1', '高中英语', 'demo'), false);
  assert.strictEqual(h.hasActivePackage(pkgs, 'stu_1', 'tch_1', '高中数学', 'real'), false);
});

test('topUp appends record and modifyRemaining syncs totalLessons while preserving initialLessons', () => {
  const base = {
    packageId: 'p1',
    status: 'active',
    initialLessons: 8,
    totalLessons: 8,
    remainingLessons: 6,
    appendRecords: [],
    changeSnapshots: []
  };
  const afterTopUp = h.applyPackageTopUp(base, 4, '管理员', '追加录', now);
  assert.strictEqual(afterTopUp.initialLessons, 8);
  assert.strictEqual(afterTopUp.totalLessons, 12);
  assert.strictEqual(afterTopUp.remainingLessons, 10);
  assert.strictEqual(afterTopUp.appendRecords.length, 1);

  const afterMod = h.modifyRemainingLessons(afterTopUp, 8, '管理员', '人工核减', now + 1000);
  assert.strictEqual(afterMod.initialLessons, 8);
  assert.strictEqual(afterMod.totalLessons, 10); // 12 + (8 - 10)
  assert.strictEqual(afterMod.remainingLessons, 8);
  assert.strictEqual(afterMod.changeSnapshots.length, 1);
});

// 5. Teacher receipt ALL-required & 7-day replay anchor = 回执确认发送时间 + 7 天
test('teacher receipt rejects missing required fields and accepts complete input', () => {
  const bad = h.validateTeacherReceiptInput({ replayUrl: 'https://meeting.tencent.com/crm/1' });
  assert.strictEqual(bad.valid, false);
  assert.ok(bad.missingFields.length >= 6);

  const good = h.validateTeacherReceiptInput({
    replayUrl: 'https://meeting.tencent.com/crm/1',
    classFeedback: '表现良好',
    classInfo: '高二数学第1讲',
    classDate: '2026-12-28',
    durationMinutes: 60,
    studentPerformance: '积极互动',
    homework: '完成讲义1-5题'
  });
  assert.strictEqual(good.valid, true);
});

test('7-day replay anchor uses confirmedSentAt + 7 days', () => {
  const confirmedSentAt = now;
  const expiresAt = h.calcReplayExpiry(confirmedSentAt);
  assert.strictEqual(expiresAt, confirmedSentAt + 7 * h.DAY_MS);
  assert.strictEqual(h.isReplayAccessible({ confirmedSentAt, replayUrl: 'https://meeting.tencent.com/crm/1', replayExpiresAt: expiresAt }, now + 6 * h.DAY_MS).accessible, true);
  assert.strictEqual(h.isReplayAccessible({ confirmedSentAt, replayUrl: 'https://meeting.tencent.com/crm/1', replayExpiresAt: expiresAt }, now + 8 * h.DAY_MS).accessible, false);
});

// 6. Student-only 3-element complaint creation
test('complaints are student-only and require 3 mandatory bindings', () => {
  assert.throws(() => h.validateComplaintInput(teacherCaller, { bookingId: 'b1', teacherId: 't1', issueDescription: '问题' }));
  const bad = h.validateComplaintInput(studentCaller, { bookingId: 'b1', teacherId: '', issueDescription: '' });
  assert.strictEqual(bad.valid, false);
  assert.strictEqual(bad.missingFields.length, 2);
  const good = h.validateComplaintInput(studentCaller, { bookingId: 'b1', teacherId: 't1', issueDescription: '回放链接无法打开' });
  assert.strictEqual(good.valid, true);
});

// 7. Sanitization & compliance
test('sanitizeForClient strips referencePrice, internalRating, appendRecords, _openid on student/teacher', () => {
  const raw = {
    _openid: 'secret_openid',
    name: '陈老师',
    referencePrice: 99,
    internalRating: 4.9,
    internalLevel: 'A',
    appendRecords: [{ deltaLessons: 4 }],
    totalLessons: 12
  };
  const stuView = h.sanitizeForClient(raw, 'student');
  assert.strictEqual('_openid' in stuView, false);
  assert.strictEqual('referencePrice' in stuView, false);
  assert.strictEqual('internalRating' in stuView, false);
  assert.strictEqual('appendRecords' in stuView, false);
  assert.strictEqual(stuView.totalLessons, 12);
});

// 8. Video allowlist P1 vs P2
test('video allowlist sets Tencent Meeting direct jump P1 and falls back P2 for others', () => {
  assert.strictEqual(h.resolveVideoJumpStrategy('https://meeting.tencent.com/crm/abc').mode, 'direct_jump');
  assert.strictEqual(h.resolveVideoJumpStrategy('https://pan.baidu.com/s/xyz').mode, 'cover_copy_sheet');
});

// 9. Sensitive words & trial cap
test('sensitive contact info is detected and masked', () => {
  const res = h.checkSensitiveWords('加我微信 abc12345 手机号 13800138000');
  assert.strictEqual(res.hasSensitive, true);
  assert.ok(!h.maskContactInfo('13800138000').includes('13800138000'));
});

test('trial booking enforces cumulative cap of 6', () => {
  assert.strictEqual(h.evaluateTrialEligibility(0).internalTier, 'tier_1_free');
  assert.strictEqual(h.evaluateTrialEligibility(5).allowed, true);
  assert.strictEqual(h.evaluateTrialEligibility(6).allowed, false);
});

console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
process.exit(failed > 0 ? 1 : 0);
