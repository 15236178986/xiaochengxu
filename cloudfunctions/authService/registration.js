'use strict';

function cleanText(value, maxLength = 80) {
  return String(value || '').trim().slice(0, maxLength);
}

function cleanSubjects(value) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.map(item => cleanText(item, 30)).filter(Boolean))].slice(0, 8);
}

function buildRegistrationRecords({
  invite,
  openid,
  name,
  phone = '',
  gradeLevel = '',
  school = '',
  subjects = [],
  accountId,
  now = Date.now()
} = {}) {
  if (!String(openid || '').trim()) throw new Error('缺少微信身份，无法绑定账号');
  const cleanName = cleanText(name, 30);
  if (!cleanName) throw new Error('请填写姓名');
  if (!invite || invite.status !== 'active') throw new Error('邀请码不可用');
  if (!['student', 'teacher'].includes(invite.targetRole)) {
    throw new Error('不允许通过邀请码创建该角色');
  }
  if (!accountId) throw new Error('缺少账号编号');

  const dataMode = invite.dataMode === 'demo' ? 'demo' : 'real';
  const common = {
    accountId,
    name: cleanName,
    role: invite.targetRole,
    isRealAdmin: false,
    openidHash: String(openid),
    dataMode,
    status: 'active',
    expiresAt: null,
    isDeleted: false,
    createdAt: now,
    updatedAt: now
  };
  const normalizedSubjects = cleanSubjects(subjects);

  if (invite.targetRole === 'student') {
    return {
      account: common,
      profileCollection: 'students',
      profile: {
        studentId: accountId,
        accountId,
        name: cleanName,
        phone: cleanText(phone, 30),
        gradeLevel: cleanText(gradeLevel, 30),
        subjects: normalizedSubjects,
        trialQuotaRemaining: 1,
        compensationTrialRemaining: 0,
        regularHoursRemaining: 0,
        status: 'active',
        dataMode,
        isDeleted: false,
        createdAt: now,
        updatedAt: now
      }
    };
  }

  return {
    account: common,
    profileCollection: 'teachers',
    profile: {
      teacherId: accountId,
      accountId,
      name: cleanName,
      phone: cleanText(phone, 30),
      school: cleanText(school, 80),
      grade: cleanText(gradeLevel, 30),
      subjects: normalizedSubjects,
      avatarUrl: '',
      wecomQrUrl: '',
      status: 'pending_review',
      reviewStatus: 'pending',
      internalLevel: '',
      giftQuotaHours: 0,
      giftQuotaUsedHours: 0,
      dataMode,
      isDeleted: false,
      createdAt: now,
      updatedAt: now
    }
  };
}

module.exports = { buildRegistrationRecords };
