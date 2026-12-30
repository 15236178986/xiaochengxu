'use strict';
const { callCloud } = require('../../../utils/request');

Page({
  data: {
    accountId: '',
    account: null,
    expiryDisplay: '长期有效',
    expiryInput: ''
  },
  onLoad(query) {
    this.setData({ accountId: query.id || query.accountId || '' });
  },
  onShow() {
    if (this.data.accountId) this.loadDetail();
  },
  loadDetail() {
    callCloud('accountService', { action: 'getAccountDetail', accountId: this.data.accountId }).then((res) => {
      if (res && res.ok && res.data && res.data.account) {
        const acc = res.data.account;
        let display = '长期有效';
        let input = '';
        if (acc.expiresAt) {
          const d = new Date(acc.expiresAt);
          if (!Number.isNaN(d.getTime())) {
            display = d.toISOString().slice(0, 10);
            input = display;
          }
        }
        this.setData({ account: acc, expiryDisplay: display, expiryInput: input });
      }
    });
  },
  onExpiryInput(e) {
    this.setData({ expiryInput: e.detail.value });
  },
  saveExpiry() {
    callCloud('accountService', {
      action: 'adjustExpiry',
      accountId: this.data.accountId,
      expiresAt: this.data.expiryInput || '长期有效'
    }).then((res) => {
      wx.showToast({ title: res && res.ok ? '已保存有效期' : (res.error || '调整失败'), icon: res && res.ok ? 'success' : 'none' });
      if (res && res.ok) this.loadDetail();
    });
  },
  disableAcc() {
    callCloud('accountService', { action: 'disableAccount', accountId: this.data.accountId }).then((res) => {
      wx.showToast({ title: res && res.ok ? '已停用账号' : (res.error || '操作失败'), icon: 'none' });
      if (res && res.ok) this.loadDetail();
    });
  },
  restoreAcc() {
    callCloud('accountService', { action: 'restoreAccount', accountId: this.data.accountId }).then((res) => {
      wx.showToast({ title: res && res.ok ? '已恢复账号' : (res.error || '操作失败'), icon: 'none' });
      if (res && res.ok) this.loadDetail();
    });
  },
  deleteAcc() {
    callCloud('accountService', { action: 'softDeleteAccount', accountId: this.data.accountId }).then((res) => {
      wx.showToast({ title: res && res.ok ? '已删除，可随时撤销' : (res.error || '操作失败'), icon: 'none' });
      if (res && res.ok) this.loadDetail();
    });
  },
  undoDeleteAcc() {
    callCloud('accountService', { action: 'restoreDeletedAccount', accountId: this.data.accountId }).then((res) => {
      wx.showToast({ title: res && res.ok ? '已恢复删除' : (res.error || '操作失败'), icon: 'none' });
      if (res && res.ok) this.loadDetail();
    });
  }
});
