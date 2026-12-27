const test = require('node:test');
const assert = require('node:assert/strict');
const packageAdjust = require('../cloudfunctions/admin/packageAdjust');
const studentProfile = require('../cloudfunctions/admin/studentProfile');
const grants = require('../cloudfunctions/admin/grants');
const operationLogs = require('../cloudfunctions/admin/operationLogs');

test('package adjustments support positive and negative deltas with expected-total protection', () => {
  const pkg = { totalLessons: 20, usedLessons: 5, pendingLessons: 2, remainingLessons: 13 };
  const positive = packageAdjust.buildAdjustRecord(pkg, 3, '补录购买课时', 'admin-1', '2026-12-27T00:00:00.000Z');
  assert.equal(positive.calc.totalAfter, 23);
  assert.equal(positive.calc.remainingAfter, 16);
  assert.equal(positive.record.action, 'admin_adjust_lessons_increase');
  const negative = packageAdjust.buildAdjustRecord(pkg, -2, '更正多发课时', 'admin-1', '2026-12-27T00:00:00.000Z');
  assert.equal(negative.calc.totalAfter, 18);
  assert.equal(negative.calc.remainingAfter, 11);
  assert.equal(negative.record.action, 'admin_adjust_lessons_decrease');
  assert.throws(() => packageAdjust.assertExpectedTotal(pkg, 21), /已被其他人调整/);
});

test('package adjustment rejects negative balance and missing reason', () => {
  const pkg = { totalLessons: 5, usedLessons: 4, pendingLessons: 1, remainingLessons: 0 };
  assert.throws(() => packageAdjust.computeAdjustment(pkg, -1), /不能少于已消课/);
  assert.throws(() => packageAdjust.validateAdjustment({ delta: 1, reason: '' }), /填写原因/);
});

test('student profile creation and patching enforce field allowlist', () => {
  const created = studentProfile.buildNewStudent({ name: '张同学', phone: '13800138000', grade: '高一' }, 'admin-1', '2026-12-27T00:00:00.000Z');
  assert.equal(created.role, 'student');
  assert.equal(created.status, 'unbound');
  assert.equal(created.trialQuota, 1);
  assert.equal(created.dataOrigin, 'real');
  const patch = studentProfile.buildStudentPatch({ name: '李同学', remark: '家长备注', studentId: 's1', dataScope: 'real', action: 'updateStudent' });
  assert.deepEqual(patch, { name: '李同学', remark: '家长备注' });
  assert.throws(() => studentProfile.buildStudentPatch({ role: 'admin' }), /不允许修改的字段/);
  assert.throws(() => studentProfile.buildStudentPatch({ trialQuota: 99 }), /不允许修改的字段/);
});

test('grant summary counts quotas and completions without introducing money settlement', () => {
  const summary = grants.summarizeGrants({
    students: [{ _id: 's1', role: 'student', name: '学员', trialQuota: 1, trialUsedCount: 2, compTrialQuota: 3, managementGiftQuota: 4, managementGiftHistory: [{ action: 'grant', delta: 5 }] }],
    teachers: [{ _id: 't1', userId: 'u1', name: '老师', teacherGiftQuota: 6, teacherGiftHistory: [{ action: 'grant', delta: 7 }] }],
    bookings: [
      { type: 'management_gift', status: 'completed' },
      { type: 'teacher_gift', status: 'completed', teacherId: 't1' },
      { type: 'trial', status: 'voided' }
    ]
  });
  assert.equal(summary.counters.trialRemaining, 1);
  assert.equal(summary.counters.trialUsed, 2);
  assert.equal(summary.counters.compTrialRemaining, 3);
  assert.equal(summary.counters.managementGiftUsed, 1);
  assert.equal(summary.counters.teacherGiftUsed, 1);
  assert.equal(summary.counters.voidedCount, 1);
  assert.equal(summary.teachers[0].remaining, 6);
});

test('operation log query filters by action and keyword and paginates', () => {
  const rows = operationLogs.collectOperationLogs({
    users: [{ _id: 's1', name: '学员甲', operationHistory: [
      { action: 'admin_create_student', by: 'admin-1', at: '2026-12-26T10:00:00.000Z', reason: '新建学员' },
      { action: 'admin_update_student', by: 'admin-1', at: '2026-12-27T10:00:00.000Z', reason: '更新资料' }
    ] }]
  }, [{ _id: 'admin-1', name: '管理员' }], { action: 'admin_update_student', keyword: '学员甲', limit: 1, offset: 0 });
  assert.equal(rows.total, 1);
  assert.equal(rows.entries[0].actorName, '管理员');
  assert.equal(rows.entries[0].actionLabel, '编辑学员');
});
