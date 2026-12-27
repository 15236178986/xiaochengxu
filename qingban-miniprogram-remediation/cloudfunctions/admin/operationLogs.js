'use strict';

// 跨集合操作日志汇总：把各集合 operationHistory 拉平成可检索记录。
const ACTION_LABELS = {
  admin_assign: '分配课时包', admin_renew: '续课',
  admin_adjust_lessons_increase: '增加正课课时', admin_adjust_lessons_decrease: '减少正课课时',
  admin_adjust_trial_quota: '增加试课次数', grant: '发放额度',
  admin_create_student: '新建学员', admin_update_student: '编辑学员',
  admin_reset_user_binding: '重置微信绑定', admin_generate_invite_code: '生成邀请码',
  admin_approve: '管理员通过回执', admin_reject: '管理员退回回执',
  admin_recall: '追回回执', admin_void: '作废回执',
  auto_release: '审核超时自动放行', auto_complete: '家长超时自动消课',
  auto_complete_formal: '自动消课扣减', parent_confirm: '家长确认消课',
  parent_confirm_formal: '家长确认扣减', teacher_submit: '教师提交回执',
  teacher_accept: '教师接课', teacher_reschedule: '教师改期',
  teacher_gift_submit: '老师赠课登记', student_reserve_formal: '学员预约正课',
  student_reserve_trial: '学员预约试课', student_cancel_formal: '学员取消预约'
};
const TARGET_LABELS = {
  users: '用户', teachers: '教师', packages: '课时包', bookings: '课程',
  invite_codes: '邀请码', teacher_internal: '教师内部档案', lesson_log_versions: '回执版本'
};
function clean(value) { return String(value === undefined || value === null ? '' : value).trim(); }
function actorIndex(actors = []) {
  const byId = new Map(), byOpenid = new Map();
  for (const row of actors) {
    if (!row) continue;
    const name = row.name || row._id;
    byId.set(row._id, name);
    if (row._openid) byOpenid.set(row._openid, name);
  }
  return { byId, byOpenid };
}
function resolveActor(actor, index) {
  if (!actor) return { id: '', name: '' };
  return { id: actor, name: index.byId.get(actor) || index.byOpenid.get(actor) || actor };
}
function describe(entry) {
  const parts = [];
  if (entry.reason) parts.push(`原因：${entry.reason}`);
  if (entry.delta !== undefined && entry.delta !== null && entry.delta !== '') parts.push(`数量：${entry.delta}`);
  if (entry.totalBefore !== undefined && entry.totalAfter !== undefined) parts.push(`总课时 ${entry.totalBefore}→${entry.totalAfter}`);
  if (entry.remainingBefore !== undefined && entry.remainingAfter !== undefined) parts.push(`剩余 ${entry.remainingBefore}→${entry.remainingAfter}`);
  if (entry.before !== undefined && entry.after !== undefined) parts.push(`${entry.before}→${entry.after}`);
  if (entry.fromStatus) parts.push(`状态 ${entry.fromStatus}`);
  if (entry.version) parts.push(`版本 v${entry.version}`);
  if (Array.isArray(entry.changed) && entry.changed.length) parts.push(`改动字段：${entry.changed.join('、')}`);
  if (entry.reviewReason) parts.push(`意见：${entry.reviewReason}`);
  return parts.join('；').slice(0, 200);
}
function collectOperationLogs(rowsByCollection = {}, actors = [], filters = {}) {
  const index = actorIndex(actors);
  const keyword = clean(filters.keyword).toLowerCase();
  const actionFilter = clean(filters.action);
  const startAt = filters.startDate ? new Date(`${filters.startDate}T00:00:00+08:00`).getTime() : null;
  const endAt = filters.endDate ? new Date(`${filters.endDate}T23:59:59+08:00`).getTime() : null;
  const entries = [];
  for (const [collection, rows] of Object.entries(rowsByCollection)) {
    for (const row of (Array.isArray(rows) ? rows : [])) {
      const history = Array.isArray(row && row.operationHistory) ? row.operationHistory : [];
      for (const item of history) {
        if (!item || !item.at) continue;
        const ts = new Date(item.at).getTime();
        if (!Number.isFinite(ts)) continue;
        if (startAt !== null && ts < startAt) continue;
        if (endAt !== null && ts > endAt) continue;
        if (actionFilter && item.action !== actionFilter) continue;
        const actor = resolveActor(item.by || '', index);
        const entry = {
          at: item.at, collection, targetTypeLabel: TARGET_LABELS[collection] || collection,
          targetId: row._id, targetName: row.name || row.studentName || row.teacherName || row.subject || row.code || row._id,
          action: item.action || '', actionLabel: ACTION_LABELS[item.action] || item.action || '操作',
          actorId: actor.id, actorName: actor.name, detail: describe(item)
        };
        if (keyword) {
          const haystack = `${entry.targetName} ${entry.actorName} ${entry.actionLabel} ${entry.detail}`.toLowerCase();
          if (!haystack.includes(keyword)) continue;
        }
        entries.push(entry);
      }
    }
  }
  entries.sort((a, b) => String(b.at).localeCompare(String(a.at)));
  const total = entries.length;
  const limit = Math.min(Math.max(Number(filters.limit) || 30, 1), 100);
  const offset = Math.max(Number(filters.offset) || 0, 0);
  return { total, offset, limit, hasMore: offset + limit < total, entries: entries.slice(offset, offset + limit) };
}
function availableActions(rowsByCollection = {}) {
  const set = new Set();
  for (const rows of Object.values(rowsByCollection)) {
    for (const row of (Array.isArray(rows) ? rows : [])) {
      if (Array.isArray(row && row.operationHistory)) row.operationHistory.forEach(item => item && item.action && set.add(item.action));
    }
  }
  return Array.from(set).sort().map(action => ({ action, label: ACTION_LABELS[action] || action }));
}
module.exports = { ACTION_LABELS, collectOperationLogs, availableActions };
