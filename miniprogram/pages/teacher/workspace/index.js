const { callCloud } = require('../../../utils/request');
Page({
  data: { bookings: [], receiptForm: null },
  onShow() {
    callCloud('bookingService', { action: 'listBookings' }).then((res) => {
      if (res && res.ok) this.setData({ bookings: res.data || [] });
    });
  },
  openReceipt(e) {
    const b = e.currentTarget.dataset.item;
    this.setData({ receiptForm: { bookingId: b.bookingId, teacherId: b.teacherId, studentId: b.studentId, replayUrl: '', classFeedback: '', classInfo: '', classDate: '', durationMinutes: '', studentPerformance: '', homework: '' } });
  },
  closeReceipt() { this.setData({ receiptForm: null }); },
  noop() {},
  onInput(e) {
    const key = e.currentTarget.dataset.key;
    this.setData({ ['receiptForm.' + key]: e.detail.value });
  },
  submitReceipt() {
    callCloud('bookingService', { action: 'submitReceipt', receipt: this.data.receiptForm }).then((res) => {
      wx.showToast({ title: res.ok ? '回执已发送，7天回放起算' : res.error, icon: 'none' });
      if (res.ok) this.closeReceipt();
    });
  }
});