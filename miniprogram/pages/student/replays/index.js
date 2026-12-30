'use strict';
const { callCloud } = require('../../../utils/request');

Page({
  data: { items: [] },
  onShow() {
    callCloud('bookingService', { action: 'listBookings' }).then((res) => {
      if (res && res.ok) {
        const items = (res.data || []).filter((b) => b.receiptId || b.status === 'receipt_sent' || b.status === 'completed');
        this.setData({ items });
      }
    });
  },
  goTeachers() { wx.redirectTo({ url: '/pages/student/teachers/index' }); },
  goCourses() { wx.redirectTo({ url: '/pages/student/bookings/index' }); },
  goReceipts() { wx.redirectTo({ url: '/pages/student/receipts/index' }); }
});
