'use strict';

// 试课 / 管理赠课 / 老师赠课 / 作废的数量汇总；不涉及金额结算。
const TYPE_LABELS = {
  trial: '试课', comp_trial: '补偿试课', formal: '正课', courtesy: '客情补偿',
  gift: '旧版赠课', teacher_gift: '老师赠课', management_gift: '管理赠课', other_nonformal: '其他非正课'
};
function num(value) { const n = Number(value); return Number.isFinite(n) ? n : 0; }
function sumHistory(history, actionName) {
  return (Array.isArray(history) ? history : []).filter(row => !actionName || row.action === actionName)
    .reduce((sum, row) => sum + num(row.delta), 0);
}
function summarizeGrants({ students = [], teachers = [], bookings = [] } = {}) {
  const studentRows = students.filter(row => row && row.role === 'student');
  const counters = {
    trialRemaining: 0, trialUsed: 0, compTrialRemaining: 0,
    managementGiftRemaining: 0, managementGiftIssued: 0, managementGiftUsed: 0,
    teacherGiftRemaining: 0, teacherGiftIssued: 0, teacherGiftUsed: 0,
    voidedCount: 0, voidedByType: {}
  };
  for (const s of studentRows) {
    counters.trialRemaining += num(s.trialQuota);
    counters.trialUsed += num(s.trialUsedCount);
    counters.compTrialRemaining += num(s.compTrialQuota);
    counters.managementGiftRemaining += num(s.managementGiftQuota);
    counters.managementGiftIssued += sumHistory(s.managementGiftHistory, 'grant');
  }
  const teacherUsage = new Map();
  for (const b of bookings) {
    if (!b) continue;
    if (b.status === 'voided') {
      counters.voidedCount += 1;
      const key = b.type || 'other_nonformal';
      counters.voidedByType[key] = (counters.voidedByType[key] || 0) + 1;
      continue;
    }
    if (b.type === 'management_gift' && b.status === 'completed') counters.managementGiftUsed += 1;
    if (b.type === 'teacher_gift' && b.status === 'completed') {
      teacherUsage.set(b.teacherId, (teacherUsage.get(b.teacherId) || 0) + 1);
      counters.teacherGiftUsed += 1;
    }
  }
  const teacherRows = teachers.filter(row => row && row.userId).map(t => {
    const issued = sumHistory(t.teacherGiftHistory, 'grant');
    counters.teacherGiftRemaining += num(t.teacherGiftQuota);
    counters.teacherGiftIssued += issued;
    return { _id: t._id, name: t.name || '', subject: t.subject || '', remaining: num(t.teacherGiftQuota), issued, used: teacherUsage.get(t._id) || 0, isDemo: t.isDemo === true || t.dataOrigin === 'demo' };
  });
  return {
    counters, teachers: teacherRows,
    students: studentRows.map(s => ({
      _id: s._id, name: s.name || '', trialRemaining: num(s.trialQuota),
      trialUsed: num(s.trialUsedCount), compTrialRemaining: num(s.compTrialQuota),
      managementGiftRemaining: num(s.managementGiftQuota),
      managementGiftIssued: sumHistory(s.managementGiftHistory, 'grant'),
      isDemo: s.isDemo === true || s.dataOrigin === 'demo'
    }))
  };
}
function recentGrantEvents({ students = [], teachers = [] } = {}, limit = 30) {
  const events = [];
  for (const s of students) {
    for (const row of (Array.isArray(s.trialQuotaHistory) ? s.trialQuotaHistory : [])) {
      events.push({ at: row.at || '', kind: '试课次数', target: s.name || s._id, delta: num(row.delta), by: row.by || '', reason: row.reason || '管理员增加试课次数', before: num(row.before), after: num(row.after) });
    }
    for (const row of (Array.isArray(s.managementGiftHistory) ? s.managementGiftHistory : [])) {
      events.push({ at: row.at || '', kind: '管理赠课', target: s.name || s._id, delta: num(row.delta), by: row.by || '', reason: row.reason || '', before: num(row.before), after: num(row.after) });
    }
  }
  for (const t of teachers) {
    for (const row of (Array.isArray(t.teacherGiftHistory) ? t.teacherGiftHistory : [])) {
      events.push({ at: row.at || '', kind: '老师赠课额度', target: t.name || t._id, delta: num(row.delta), by: row.by || '', reason: row.reason || '', before: num(row.before), after: num(row.after) });
    }
  }
  return events.sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, Math.max(1, limit));
}
module.exports = { TYPE_LABELS, summarizeGrants, recentGrantEvents };
