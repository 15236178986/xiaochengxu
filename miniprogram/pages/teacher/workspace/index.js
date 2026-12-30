'use strict';
const { callCloud } = require('../../../utils/request');
const STATUS_MAP = { pending_teacher: '待处理申请', confirmed: '待回执', receipt_sent: '已发回执', completed: '已完成', declined: '已婉拒', disputed: '待处理反馈' };
Page({
  data: { tab: 'all', bookings: [], filtered: [], pendingReceiptCount: 0, receiptForm: null, form: {} },
  onLoad(opts) { if (opts && opts.tab === 'receipts') this.setData({ tab: 'receipts' }); },
  onShow() { this.load(); },
  switchTab(e) { this.setData({ tab: e.currentTarget.dataset.tab }, () => this.applyFilter()); },
  load() {
    callCloud('bookingService', { action: 'listBookings' }).then((res) => {
      const bookings = ((res && res.data) || []).map(b => Object.assign({}, b, { statusLabel: STATUS_MAP[b.status] || b.status }));
      const pendingReceiptCount = bookings.filter(b => b.status === 'confirmed').length;
      this.setData({ bookings, pendingReceiptCount }, () => this.applyFilter());
    });
  },
  applyFilter() {
    const filtered = this.data.tab === 'receipts'
      ? this.data.bookings.filter(b => b.status === 'confirmed')
      : this.data.bookings;
    this.setData({ filtered });
  },
  acceptReq(e) {
    callCloud('bookingService', { action: 'respondBookingRequest', bookingId: e.currentTarget.dataset.id, accept: true }).then(() => {
      wx.showToast({ title: '已接受申请', icon: 'success' }); this.load();
    });
  },
  declineReq(e) {
    callCloud('bookingService', { action: 'respondBookingRequest', bookingId: e.currentTarget.dataset.id, accept: false }).then(() => {
      wx.showToast({ title: '已婉拒', icon: 'none' }); this.load();
    });
  },
  openReceipt(e) { this.setData({ receiptForm: e.currentTarget.dataset.item, form: {} }); },
  closeReceipt() { this.setData({ receiptForm: null }); },
  noop() {},
  onInput(e) { this.setData({ ['form.' + e.currentTarget.dataset.key]: e.detail.value }); },
  submitReceipt() {
    const f = this.data.form;
    const req = ['replayUrl', 'classFeedback', 'classInfo', 'classDate', 'durationMinutes', 'studentPerformance', 'homework'];
    if (req.some(k => !String(f[k] || '').trim())) {
      wx.showToast({ title: '请填写全部必填项', icon: 'none' }); return;
    }
    callCloud('bookingService', { action: 'submitReceipt', bookingId: this.data.receiptForm.bookingId, ...f }).then(() => {
      wx.showToast({ title: '回执已发送', icon: 'success' }); this.closeReceipt(); this.load();
    });
  }
});
