'use strict';
const { callCloud } = require('../../../utils/request');
const ROLE_MAP = { admin: '管理员', teacher: '老师', student: '学生' };
function fmtDate(ts) {
  if (!ts) return '长期有效';
  const d = new Date(ts);
  if (isNaN(d.getTime())) return '长期有效';
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
Page({
  data: { list: [], filtered: [], keyword: '', roleFilter: 'all' },
  onShow() { this.load(); },
  load() {
    callCloud('accountService', { action: 'listAccounts' }).then((res) => {
      const list = ((res && res.data) || []).map((a) => Object.assign({}, a, {
        roleLabel: ROLE_MAP[a.role] || a.role,
        expiryLabel: a.role === 'admin' ? '长期有效' : ('至 ' + fmtDate(a.expiresAt))
      }));
      this.setData({ list }, () => this.applyFilter());
    });
  },
  onSearch(e) { this.setData({ keyword: e.detail.value || '' }, () => this.applyFilter()); },
  onRoleFilter(e) { this.setData({ roleFilter: e.currentTarget.dataset.role }, () => this.applyFilter()); },
  applyFilter() {
    const kw = (this.data.keyword || '').trim().toLowerCase();
    const rf = this.data.roleFilter;
    const filtered = this.data.list.filter((a) => {
      if (rf === 'disabled' && a.status !== 'disabled') return false;
      if ((rf === 'teacher' || rf === 'student') && a.role !== rf) return false;
      if (kw && !String(a.name || '').toLowerCase().includes(kw) && !String(a.accountId || '').toLowerCase().includes(kw)) return false;
      return true;
    });
    this.setData({ filtered });
  },
  openDetail(e) { wx.navigateTo({ url: '/pages/admin/account-detail/index?id=' + e.currentTarget.dataset.id }); }
});
