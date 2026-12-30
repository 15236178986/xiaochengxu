'use strict';

const STATUS_LABELS = {
  pending: '待处理',
  pending_teacher: '待接单',
  pending_review: '待审核',
  confirmed: '已确认',
  receipt_sent: '待确认',
  completed: '已完成',
  disputed: '申诉中',
  cancelled: '已取消',
  declined: '已拒绝',
  rejected: '已驳回',
  approved: '已通过',
  resolved: '已处理',
  withdrawn: '已撤回',
  active: '正常',
  disabled: '已停用',
  published: '在岗中',
  draft: '草稿',
  submitted: '已提交'
};

const ROLE_LABELS = {
  admin: '管理员',
  teacher: '老师',
  student: '学生'
};

function statusLabel(s) {
  return STATUS_LABELS[s] || s || '待处理';
}

function roleLabel(r) {
  return ROLE_LABELS[r] || r || '用户';
}

module.exports = { STATUS_LABELS, ROLE_LABELS, statusLabel, roleLabel };
