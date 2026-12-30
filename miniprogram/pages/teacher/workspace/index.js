'use strict';
const { callCloud } = require('../../../utils/request');
const STATUS_MAP = { pending_teacher: '待处理申请', confirmed: '待回执', receipt_sent: '已发回执', completed: '已完成', declined: '已婉拒', disputed: '待处理反馈' };
Page({
  data: {
    tab: 'all', bookings: [], filtered: [], pendingReceiptCount: 0,
    receiptForm: null, form: {},
    declineModal: null, declineReason: ''
  },
  onLoad(opts) { if (opts && opts.tab === 'receipts') this.setData({ tab: 'receipts' }); },
  onShow() { this.load(); },
  switchTab(e) { this.setData({ tab: e.currentTarget.dataset.tab }, () => this.applyFilter()); },
  load() {
    callCloud('bookingService', { action: 'listBookings' }).then((res) => {
      if (!res || !res.ok) return;
      const bookings = (res.data || []).map(b => Object.assign({}, b, { statusLabel: STATUS_MAP[b.status] || b.status }));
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
    callCloud('bookingService', { action: 'respondBookingRequest', bookingId: e.currentTarget.dataset.id, accept: true, decision: 'accept' }).then((res) => {
      if (!res || !res.ok) { wx.showToast({ title: (res && res.error) || '操作失败', icon: 'none' }); return; }
      wx.showToast({ title: '已接受申请', icon: 'success' }); this.load();
    });
  },
  declineReq(e) {
    this.setData({ declineModal: e.currentTarget.dataset.id, declineReason: '' });
  },
  closeDecline() { this.setData({ declineModal: null, declineReason: '' }); },
  onDeclineInput(e) { this.setData({ declineReason: e.detail.value || '' }); },
  confirmDecline() {
    const reason = (this.data.declineReason || '').trim();
    if (!reason) { wx.showToast({ title: '请填写婉拒原因', icon: 'none' }); return; }
    callCloud('bookingService', { action: 'respondBookingRequest', bookingId: this.data.declineModal, accept: false, decision: 'decline', reason }).then((res) => {
      if (!res || !res.ok) { wx.showToast({ title: (res && res.error) || '操作失败', icon: 'none' }); return; }
      wx.showToast({ title: '已婉拒', icon: 'none' }); this.closeDecline(); this.load();
    });
  },
  openReceipt(e) {
    const item = e.currentTarget.dataset.item;
    this.setData({ receiptForm: item, form: { classDate: item.classDate || '', durationMinutes: item.durationMinutes || '60' } });
  },
  closeReceipt() { this.setData({ receiptForm: null }); },
  noop() {},
  onInput(e) { this.setData({ ['form.' + e.currentTarget.dataset.key]: e.detail.value }); },
  onDateChange(e) { this.setData({ 'form.classDate': e.detail.value }); },
  submitReceipt() {
    const f = this.data.form;
    const req = ['replayUrl', 'classFeedback', 'classInfo', 'classDate', 'durationMinutes', 'studentPerformance', 'homework'];
    if (req.some(k => !String(f[k] || '').trim())) {
      wx.showToast({ title: '请填写全部必填项', icon: 'none' }); return;
    }
    if (!String(f.replayUrl || '').trim().startsWith('https://')) {
      wx.showToast({ title: '回放链接需以 https:// 开头', icon: 'none' }); return;
    }
    if (!(Number(f.durationMinutes) > 0)) {
      wx.showToast({ title: '课堂时长须大于 0 分钟', icon: 'none' }); return;
    }
    callCloud('bookingService', { action: 'submitReceipt', bookingId: this.data.receiptForm.bookingId, ...f }).then((res) => {
      if (!res || !res.ok) { wx.showToast({ title: (res && res.error) || '发送失败', icon: 'none' }); return; }
      wx.showToast({ title: '回执已发送', icon: 'success' }); this.closeReceipt(); this.load();
    });
  }
});
