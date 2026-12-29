'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { buildRegistrationRecords } = require('../cloudfunctions/authService/registration');

test('student invite creates a bound student account with the default first trial entitlement', () => {
  const result = buildRegistrationRecords({
    invite: { code: 'STU1', targetRole: 'student', dataMode: 'real', status: 'active' },
    openid: 'wx-openid-1',
    name: '学员甲',
    gradeLevel: '高二',
    accountId: 'stu_test_1',
    now: 1000
  });
  assert.equal(result.account.role, 'student');
  assert.equal(result.account.openidHash, 'wx-openid-1');
  assert.equal(result.account.isRealAdmin, false);
  assert.equal(result.profile.studentId, 'stu_test_1');
  assert.equal(result.profile.trialQuotaRemaining, 1);
  assert.equal(result.profile.dataMode, 'real');
});

test('teacher invite creates a pending-review teacher profile and does not grant admin privileges', () => {
  const result = buildRegistrationRecords({
    invite: { code: 'TCH1', targetRole: 'teacher', dataMode: 'demo', status: 'active' },
    openid: 'wx-openid-2',
    name: '教师甲',
    subjects: ['高中数学'],
    accountId: 'tch_test_1',
    now: 2000
  });
  assert.equal(result.account.role, 'teacher');
  assert.equal(result.account.isRealAdmin, false);
  assert.equal(result.account.dataMode, 'demo');
  assert.equal(result.profile.teacherId, 'tch_test_1');
  assert.equal(result.profile.status, 'pending_review');
  assert.equal(result.profile.reviewStatus, 'pending');
});

test('registration rejects missing OpenID, missing name, invalid roles and admin invitations', () => {
  const base = { invite: { targetRole: 'student', status: 'active', dataMode: 'real' }, name: '甲', accountId: 's1', now: 1 };
  assert.throws(() => buildRegistrationRecords({ ...base, openid: '' }), /微信身份/);
  assert.throws(() => buildRegistrationRecords({ ...base, openid: 'wx', name: '' }), /姓名/);
  assert.throws(() => buildRegistrationRecords({ ...base, openid: 'wx', invite: { targetRole: 'admin', status: 'active' } }), /不允许/);
});
