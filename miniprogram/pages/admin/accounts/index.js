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
  data: { list: [], filtered: [], keyword: '', roleFilter: 'all', lastInviteCode: '' },
  onShow() { this.load(); },
  load() {
    callCloud('accountService', { action: 'listAccounts' }).then((res) => {
      if (!res || !res.ok) {
        wx.showToast({ title: (res && res.error) || '加载失败', icon: 'none' });
        return;
      }
      const list = (res.data || []).map((a) => Object.assign({}, a, {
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
  issueInvite(e) {
    const targetRole = e.currentTarget.dataset.role === 'teacher' ? 'teacher' : 'student';
    callCloud('authService', { action: 'issueInviteCode', targetRole, validDays: 7 }).then((res) => {
      if (!res || !res.ok) {
        wx.showToast({ title: (res && res.error) || '签发失败', icon: 'none' });
        return;
      }
      const code = (res.data && res.data.code) || '';
      this.setData({ lastInviteCode: code });
      wx.showToast({ title: '已签发：' + code, icon: 'none' });
    });
  },
  copyInviteCode() {
    if (!this.data.lastInviteCode) return;
    wx.setClipboardData({
      data: this.data.lastInviteCode,
      success: () => wx.showToast({ title: '邀请码已复制', icon: 'success' })
    });
  },
  openDetail(e) { wx.navigateTo({ url: '/pages/admin/account-detail/index?id=' + e.currentTarget.dataset.id }); }
});
