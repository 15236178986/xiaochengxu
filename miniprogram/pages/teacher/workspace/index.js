'use strict';
const { callCloud } = require('../../../utils/request');

Page({
  data: { bookings: [], receiptForm: null },
  onShow() { this.loadData(); },
  loadData() {
    callCloud('bookingService', { action: 'listBookings' }).then((res) => {
      if (res && res.ok) this.setData({ bookings: res.data || [] });
    });
  },
  goStudents() { wx.redirectTo({ url: '/pages/teacher/packages/index' }); },
  goProfile() { wx.redirectTo({ url: '/pages/teacher/profile/index' }); },
  acceptReq(e) {
    callCloud('bookingService', { action: 'respondBookingRequest', bookingId: e.currentTarget.dataset.id, decision: 'accept' }).then((res) => {
      wx.showToast({ title: res && res.ok ? '已接受申请' : (res.error || '操作失败'), icon: 'none' });
      if (res && res.ok) this.loadData();
    });
  },
  declineReq(e) {
    callCloud('bookingService', { action: 'respondBookingRequest', bookingId: e.currentTarget.dataset.id, decision: 'decline', reason: '时间暂不合适' }).then((res) => {
      wx.showToast({ title: res && res.ok ? '已婉拒申请' : (res.error || '操作失败'), icon: 'none' });
      if (res && res.ok) this.loadData();
    });
  },
  openReceipt(e) {
    const item = e.currentTarget.dataset.item;
    this.setData({
      receiptForm: { bookingId: item.bookingId, teacherId: item.teacherId, studentId: item.studentId }
    });
  },
  closeReceipt() { this.setData({ receiptForm: null }); },
  noop() {},
  onInput(e) {
    const key = e.currentTarget.dataset.key;
    this.setData({ [`receiptForm.${key}`]: e.detail.value });
  },
  submitReceipt() {
    callCloud('bookingService', { action: 'submitReceipt', receipt: this.data.receiptForm }).then((res) => {
      if (res && res.ok) {
        wx.showToast({ title: '回执已发送，回放保留 7 天', icon: 'none' });
        this.setData({ receiptForm: null });
        this.loadData();
      } else {
        wx.showToast({ title: res.error || '请补全必填项', icon: 'none' });
      }
    });
  }
});
