const { callCloud } = require('../../../utils/request');
Page({
  data: { activeRole: 'teacher', list: [] },
  onShow() { this.load(); },
  switchRole(e) { this.setData({ activeRole: e.currentTarget.dataset.role }); this.load(); },
  load() {
    callCloud('accountService', { action: 'listAccounts', role: this.data.activeRole }).then((res) => {
      if (res && res.ok) this.setData({ list: res.data || [] });
    });
  },
  issueInvite() {
    callCloud('authService', { action: 'issueInviteCode', targetRole: this.data.activeRole, validDays: 7 }).then((res) => {
      wx.showToast({ title: res.ok ? '已发放: ' + res.data.code : res.error, icon: 'none' });
    });
  },
  renewAccount(e) {
    callCloud('accountService', { action: 'renewAccount', accountId: e.currentTarget.dataset.id, extendDays: 90 }).then(() => this.load());
  },
  disableAccount(e) {
    callCloud('accountService', { action: 'disableAccount', accountId: e.currentTarget.dataset.id }).then(() => this.load());
  },
  softDeleteAccount(e) {
    callCloud('accountService', { action: 'softDeleteAccount', accountId: e.currentTarget.dataset.id }).then(() => this.load());
  },
  openDetail(e) { wx.navigateTo({ url: '/pages/admin/account-detail/index?id=' + e.currentTarget.dataset.id }); }
});