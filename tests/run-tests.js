'use strict';

const assert = require('assert');
const h = require('../cloudfunctions/common/helpers');

let passed = 0;
let failed = 0;

function run(name, fn) {
  try {
    fn();
    console.log(`PASS: ${name}`);
    passed += 1;
  } catch (err) {
    console.error(`FAIL: ${name} -> ${err.message}`);
    failed += 1;
  }
}

run('non-admin cannot override dataMode to demo', () => {
  const mode = h.normalizeDataMode('demo', { role: 'student', isRealAdmin: false, boundDataMode: 'real' });
  assert.strictEqual(mode, 'real');
});

run('filterByDataMode strictly isolates demo vs real and hides soft-deleted records', () => {
  const rows = [
    { id: 1, dataMode: 'demo', isDeleted: false },
    { id: 2, dataMode: 'real', isDeleted: false },
    { id: 3, dataMode: 'demo', isDeleted: true }
  ];
  assert.deepStrictEqual(h.filterByDataMode(rows, 'demo').map((r) => r.id), [1]);
  assert.deepStrictEqual(h.filterByDataMode(rows, 'real').map((r) => r.id), [2]);
});

run('admin account is exempt from expiry while non-admin expires', () => {
  const past = Date.now() - 86400000;
  assert.strictEqual(h.isAccountExpired({ role: 'admin', expiresAt: past }), false);
  assert.strictEqual(h.isAccountExpired({ role: 'teacher', expiresAt: past }), true);
});

run('admin cannot issue/redeem role-overriding invite code to self', () => {
  const admin = { role: 'admin', isRealAdmin: true, accountId: 'adm_1' };
  assert.throws(() => h.assertCanIssueOrRedeemInvite({ actor: admin, targetAccountId: 'adm_1', targetRole: 'student', action: 'issue' }));
  assert.throws(() => h.assertCanIssueOrRedeemInvite({ actor: admin, action: 'redeem' }));
});

run('deactivation freezes remaining packages, cancels unfinished bookings, preserves finished classes', () => {
  const effects = h.buildDeactivationEffects({
    accountId: 'stu_1',
    role: 'student',
    packages: [{ packageId: 'p1', studentId: 'stu_1', status: 'active', remainingLessons: 4, isDeleted: false }],
    bookings: [
      { bookingId: 'b1', studentId: 'stu_1', status: 'confirmed', isDeleted: false },
      { bookingId: 'b2', studentId: 'stu_1', status: 'receipt_sent', classFinished: true, isDeleted: false }
    ]
  });
  assert.deepStrictEqual(effects.frozenPackageIds, ['p1']);
  assert.deepStrictEqual(effects.cancelledBookingIds, ['b1']);
  assert.deepStrictEqual(effects.preservedFinishedBookingIds, ['b2']);
});

run('single active package enforced per (studentId, teacherId, subject)', () => {
  const pkgs = [{ studentId: 's1', teacherId: 't1', subject: '数学', status: 'active', dataMode: 'real', isDeleted: false }];
  assert.strictEqual(h.hasActivePackage(pkgs, 's1', 't1', '数学', 'real'), true);
  assert.strictEqual(h.hasActivePackage(pkgs, 's1', 't1', '英语', 'real'), false);
});

run('topUp appends record and modifyRemaining syncs totalLessons while preserving initialLessons', () => {
  const base = { packageId: 'p1', status: 'active', initialLessons: 10, totalLessons: 10, remainingLessons: 6, appendRecords: [] };
  const topped = h.applyPackageTopUp(base, 4, '管理员', '续课');
  assert.strictEqual(topped.totalLessons, 14);
  assert.strictEqual(topped.remainingLessons, 10);
  const modified = h.modifyRemainingLessons(topped, 8, '管理员', '校准');
  assert.strictEqual(modified.totalLessons, 12);
  assert.strictEqual(modified.initialLessons, 10);
});

run('undoAppendRecord reverses exact delta and marks record undone', () => {
  const base = { packageId: 'p1', status: 'active', initialLessons: 10, totalLessons: 10, remainingLessons: 6, appendRecords: [] };
  const topped = h.applyPackageTopUp(base, 4, '管理员', '续课');
  const recId = topped.appendRecords[0].recordId;
  const undone = h.undoAppendRecord(topped, recId);
  assert.strictEqual(undone.totalLessons, 10);
  assert.strictEqual(undone.remainingLessons, 6);
  assert.strictEqual(undone.appendRecords[0].undone, true);
  assert.throws(() => h.undoAppendRecord(undone, recId));
});

run('teacher receipt rejects missing required fields and accepts complete input', () => {
  assert.strictEqual(h.validateTeacherReceiptInput({}).valid, false);
  assert.strictEqual(h.validateTeacherReceiptInput({
    replayUrl: 'https://meeting.tencent.com/r/1',
    classFeedback: '表现好',
    classInfo: '函数专题',
    classDate: '2026-12-29',
    durationMinutes: 60,
    studentPerformance: '专注',
    homework: '完成课后习题'
  }).valid, true);
});

run('7-day replay anchor uses confirmedSentAt + 7 days', () => {
  const start = 1700000000000;
  assert.strictEqual(h.calcReplayExpiry(start), start + 7 * 86400000);
});

run('complaints are student-only and require 3 mandatory bindings', () => {
  const stu = { role: 'student', accountId: 's1' };
  assert.strictEqual(h.validateComplaintInput(stu, { bookingId: 'b1', teacherId: 't1', issueDescription: '超时未发回执' }).valid, true);
  assert.strictEqual(h.validateComplaintInput(stu, { bookingId: 'b1' }).valid, false);
  assert.throws(() => h.validateComplaintInput({ role: 'teacher' }, { bookingId: 'b1', teacherId: 't1', issueDescription: 'x' }));
});

run('sanitizeForClient strips referencePrice, internalRating, appendRecords, _openid on student/teacher', () => {
  const clean = h.sanitizeForClient({ name: '林老师', _openid: 'x', referencePrice: 100, internalRating: 'A', appendRecords: [1] }, 'student');
  assert.strictEqual(clean._openid, undefined);
  assert.strictEqual(clean.referencePrice, undefined);
  assert.strictEqual(clean.internalRating, undefined);
  assert.strictEqual(clean.appendRecords, undefined);
});

run('video allowlist sets Tencent Meeting direct jump P1 and falls back P2 for others', () => {
  assert.strictEqual(h.resolveVideoJumpStrategy('https://meeting.tencent.com/v2/cloud-record/1').mode, 'direct_jump');
  assert.strictEqual(h.resolveVideoJumpStrategy('https://pan.baidu.com/s/123').mode, 'cover_copy_sheet');
});

run('sensitive contact info is detected and masked', () => {
  assert.strictEqual(h.checkSensitiveWords('加我微信 abc12345').hasSensitive, true);
  assert.strictEqual(h.maskContactInfo('电话 13800138000').includes('13800138000'), false);
});

run('trial booking enforces cumulative cap of 6', () => {
  assert.strictEqual(h.evaluateTrialEligibility(0).allowed, true);
  assert.strictEqual(h.evaluateTrialEligibility(6).allowed, false);
});

run('regular booking dual gate rejects unconverted or zero-credit student', () => {
  assert.strictEqual(h.evaluateRegularBookingGate({ converted: false, regularCredits: 5 }).allowed, false);
  assert.strictEqual(h.evaluateRegularBookingGate({ converted: true, regularCredits: 0 }).allowed, false);
  assert.strictEqual(h.evaluateRegularBookingGate({ converted: true, regularCredits: 3 }).allowed, true);
});

run('validateBookingRequest enforces regular dual gate and trial cap', () => {
  const badReg = h.validateBookingRequest({ type: 'regular', teacherId: 't1', subject: '数学', preferredTime: '周六', converted: false, regularCredits: 4 });
  assert.strictEqual(badReg.valid, false);
  const okReg = h.validateBookingRequest({ type: 'regular', teacherId: 't1', subject: '数学', preferredTime: '周六', converted: true, regularCredits: 4 });
  assert.strictEqual(okReg.valid, true);
  const badTrial = h.validateBookingRequest({ type: 'trial', teacherId: 't1', subject: '数学', preferredTime: '周六', usedTrialCount: 6 });
  assert.strictEqual(badTrial.valid, false);
});

run('validateCompensationRequest requires student, reason, and positive hours', () => {
  assert.strictEqual(h.validateCompensationRequest({ studentId: 's1', hours: 1, reason: '网络卡顿' }).valid, true);
  assert.strictEqual(h.validateCompensationRequest({ studentId: 's1', hours: 0, reason: '' }).valid, false);
});

run('validateReceiptConfirmationChoice enforces two-choice normal vs complaint', () => {
  const stu = { role: 'student', accountId: 's1' };
  assert.strictEqual(h.validateReceiptConfirmationChoice(stu, { choice: 'normal', bookingId: 'b1' }).valid, true);
  assert.strictEqual(h.validateReceiptConfirmationChoice(stu, { choice: 'complaint', bookingId: 'b1', teacherId: 't1' }).valid, false);
  assert.strictEqual(h.validateReceiptConfirmationChoice(stu, { choice: 'complaint', bookingId: 'b1', teacherId: 't1', issueDescription: '未按时结束' }).valid, true);
});

run('validateTeacherShowcase validates HTTPS video URLs and normalizes cases/highlights', () => {
  assert.strictEqual(h.isValidHttpsUrl('https://meeting.tencent.com/demo/1'), true);
  assert.strictEqual(h.isValidHttpsUrl('http://insecure.example.com/1'), false);
  const bad = h.validateTeacherShowcase({ videos: [{ title: '试讲', url: 'http://bad.com/v' }] });
  assert.strictEqual(bad.valid, false);
  const ok = h.validateTeacherShowcase({
    education: '北师大数学',
    highlights: ['思路清晰', ''],
    cases: [{ studentTag: '八年级', period: '12节', outcome: '几何更清晰' }],
    videos: [{ title: '试讲', url: 'https://meeting.tencent.com/demo/1' }]
  });
  assert.strictEqual(ok.valid, true);
  assert.strictEqual(ok.normalized.highlights.length, 1);
  assert.strictEqual(ok.normalized.cases.length, 1);
});

run('bidirectional pool migration allows real/demo/unclassified/archived transitions', () => {
  assert.strictEqual(h.canTransitionPool('real', 'demo'), true);
  assert.strictEqual(h.canTransitionPool('demo', 'real'), true);
  assert.strictEqual(h.canTransitionPool('unclassified', 'real'), true);
  assert.strictEqual(h.canTransitionPool('real', 'archived'), true);
  assert.strictEqual(h.canTransitionPool('archived', 'real'), true);
  assert.strictEqual(h.canTransitionPool('real', 'real'), false);
});

run('buildChangeDiff and formatCsvWithBom work accurately', () => {
  const diff = h.buildChangeDiff({ status: 'active', hours: 2 }, { status: 'disabled', hours: 2 });
  assert.strictEqual(diff.length, 1);
  assert.strictEqual(diff[0].field, 'status');
  const csv = h.formatCsvWithBom(['姓名', '备注'], [['林知夏', '含,逗号']]);
  assert.strictEqual(csv.startsWith('\uFEFF'), true);
  assert.strictEqual(csv.includes('"含,逗号"'), true);
});

console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
process.exit(failed > 0 ? 1 : 0);
