'use strict';

// 学员档案字段白名单与校验。身份、绑定、课程权益和示例标记不得经此入口修改。
const STUDENT_STATUS = ['active', 'unbound', 'disabled'];
const ALLOWED_FIELDS = ['name', 'phone', 'grade', 'targetSubject', 'remark', 'status'];

function cleanText(value, max) {
  return String(value === undefined || value === null ? '' : value).trim().slice(0, max);
}
function validateName(name) {
  const value = cleanText(name, 20);
  if (value.length < 2) throw new Error('学员姓名至少 2 个字');
  return value;
}
function normalizePhone(phone) {
  const raw = cleanText(phone, 20).replace(/[^0-9]/g, '');
  if (!raw) return '';
  if (raw.length !== 11 || raw[0] !== '1') throw new Error('手机号须为 11 位有效号码');
  return raw;
}
function buildNewStudent(input = {}, operatorId, nowIso, options = {}) {
  const name = validateName(input.name);
  const phone = normalizePhone(input.phone);
  const isDemo = Boolean(options.isDemo);
  return {
    _openid: '', role: 'student', name, phone,
    grade: cleanText(input.grade, 20), targetSubject: cleanText(input.targetSubject, 20),
    remark: cleanText(input.remark, 300), trialUsedCount: 0, trialQuota: 1,
    compTrialQuota: 0, status: 'unbound', createdBy: operatorId, createdSource: 'admin',
    isDemo, dataOrigin: isDemo ? 'demo' : 'real',
    operationHistory: [{ action: 'admin_create_student', by: operatorId, at: nowIso, demo: isDemo }],
    createdAt: nowIso, updatedAt: nowIso
  };
}
function buildStudentPatch(input = {}) {
  const patch = {};
  if (input.name !== undefined) patch.name = validateName(input.name);
  if (input.phone !== undefined) patch.phone = normalizePhone(input.phone);
  if (input.grade !== undefined) patch.grade = cleanText(input.grade, 20);
  if (input.targetSubject !== undefined) patch.targetSubject = cleanText(input.targetSubject, 20);
  if (input.remark !== undefined) patch.remark = cleanText(input.remark, 300);
  if (input.status !== undefined) {
    const status = cleanText(input.status, 20);
    if (!STUDENT_STATUS.includes(status)) throw new Error('学员状态只能是 active / unbound / disabled');
    patch.status = status;
  }
  const unknown = Object.keys(input).filter(key => !ALLOWED_FIELDS.includes(key) && !['studentId', 'action', 'dataScope'].includes(key));
  if (unknown.length) throw new Error(`不允许修改的字段：${unknown.join('、')}`);
  if (!Object.keys(patch).length) throw new Error('没有可更新的字段');
  return patch;
}
function summarizeStudent(student, packages = []) {
  const list = Array.isArray(packages) ? packages : [];
  const active = list.filter(row => row.status === 'active');
  return {
    _id: student._id, name: student.name || '', phone: student.phone || '',
    grade: student.grade || '', targetSubject: student.targetSubject || '',
    remark: student.remark || '', status: student.status || '',
    openidBound: Boolean(student._openid && !String(student._openid).startsWith('RESET_')),
    inviteCodeUsed: student.inviteCodeUsed || '',
    isDemo: student.isDemo === true || student.dataOrigin === 'demo',
    trialQuota: Number(student.trialQuota || 0), trialUsedCount: Number(student.trialUsedCount || 0),
    compTrialQuota: Number(student.compTrialQuota || 0), packageCount: list.length,
    activePackageCount: active.length,
    formalRemaining: active.reduce((sum, row) => sum + Number(row.remainingLessons || 0), 0),
    pendingLessons: active.reduce((sum, row) => sum + Number(row.pendingLessons || 0), 0),
    usedLessons: list.reduce((sum, row) => sum + Number(row.usedLessons || 0), 0),
    createdAt: student.createdAt || ''
  };
}
module.exports = { STUDENT_STATUS, ALLOWED_FIELDS, validateName, normalizePhone, buildNewStudent, buildStudentPatch, summarizeStudent };
