'use strict';
const { callCloud } = require('../../../utils/request');
const { roleLabel, statusLabel } = require('../../../utils/labels');
function fmt(ts) {
  if (!ts) return '长期有效';
  const d = new Date(ts);
  return isNaN(d.getTime()) ? '长期有效' : (d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'));
}
Page({
  data: { accountId: '', account: null, expiryDisplay: '长期有效', expiryInput: '', showExpirySheet: false },
  onLoad(opts) { this.setData({ accountId: (opts && (opts.accountId || opts.id)) || '' }); },
  onShow() { if (this.data.accountId) this.load(); },
  load() {
    callCloud('accountService', { action: 'getAccountDetail', accountId: this.data.accountId }).then((res) => {
      if (res && res.ok && res.data) {
        const raw = res.data.account || res.data;
        const acc = Object.assign({}, raw, { roleLabel: raw.roleLabel || roleLabel(raw.role), statusLabel: raw.statusLabel || statusLabel(raw.status) });
        this.setData({ account: acc, expiryDisplay: fmt(acc.expiresAt), expiryInput: acc.expiresAt ? fmt(acc.expiresAt) : '2027-06-30' });
      }
    });
  },
  openExpirySheet() { this.setData({ showExpirySheet: true }); },
  closeExpirySheet() { this.setData({ showExpirySheet: false }); },
  noop() {},
  onDateChange(e) { this.setData({ expiryInput: e.detail.value }); },
  pickPreset(e) {
    const val = e.currentTarget.dataset.days;
    if (val === 'forever') {
      callCloud('accountService', { action: 'adjustExpiry', accountId: this.data.accountId, expiresAt: null }).then(() => {
        wx.showToast({ title: '已设为长期有效', icon: 'success' });
        this.setData({ showExpirySheet: false }); this.load();
      });
      return;
    }
    const base = (this.data.account && this.data.account.expiresAt && this.data.account.expiresAt > Date.now()) ? this.data.account.expiresAt : Date.now();
    const next = base + Number(val) * 86400000;
    this.setData({ expiryInput: fmt(next) });
  },
  saveExpiry() {
    const ts = this.data.expiryInput ? new Date(this.data.expiryInput + 'T23:59:59').getTime() : null;
    callCloud('accountService', { action: 'adjustExpiry', accountId: this.data.accountId, expiresAt: ts }).then(() => {
      wx.showToast({ title: '有效期已更新', icon: 'success' });
      this.setData({ showExpirySheet: false }); this.load();
    });
  },
  disableAcc() {
    callCloud('accountService', { action: 'disableAccount', accountId: this.data.accountId }).then(() => { wx.showToast({ title: '已停用', icon: 'none' }); this.load(); });
  },
  restoreAcc() {
    callCloud('accountService', { action: 'restoreAccount', accountId: this.data.accountId }).then(() => { wx.showToast({ title: '已恢复', icon: 'success' }); this.load(); });
  },
  deleteAcc() {
    callCloud('accountService', { action: 'softDeleteAccount', accountId: this.data.accountId }).then(() => { wx.showToast({ title: '已删除', icon: 'none' }); this.load(); });
  },
  undoDeleteAcc() {
    callCloud('accountService', { action: 'restoreDeletedAccount', accountId: this.data.accountId }).then(() => { wx.showToast({ title: '已撤销删除', icon: 'success' }); this.load(); });
  }
});
