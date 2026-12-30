'use strict';
const { callCloud } = require('../../../utils/request');

Page({
  data: { items: [] },
  onShow() {
    callCloud('bookingService', { action: 'listBookings' }).then((res) => {
      if (!res || !res.ok) return;
      const base = (res.data || []).filter((b) => b.receiptId || b.status === 'receipt_sent' || b.status === 'completed');
      const now = Date.now();
      const hydrated = base.map((b) => {
        const exp = b.replayExpiresAt || (b.confirmedSentAt ? b.confirmedSentAt + 7 * 86400000 : 0);
        const expired = Boolean(exp && now > exp);
        return Object.assign({}, b, { expired, replayStatusLabel: expired ? '已过期' : '有效期内' });
      });
      this.setData({ items: hydrated });
      hydrated.forEach((b, idx) => {
        callCloud('bookingService', { action: 'getReplayAccess', bookingId: b.bookingId, receiptId: b.receiptId || '' }).then((r) => {
          if (r && r.ok && r.data) {
            const expFlag = Boolean(r.data.expired || r.data.accessible === false);
            this.setData({
              ['items[' + idx + '].expired']: expFlag,
              ['items[' + idx + '].replayStatusLabel']: expFlag ? '已过期' : '有效期内',
              ['items[' + idx + '].replayUrl']: expFlag ? '' : (r.data.url || b.replayUrl || ''),
              ['items[' + idx + '].replayExtractCode']: expFlag ? '' : (r.data.extractCode || b.replayExtractCode || '')
            });
          }
        });
      });
    });
  },
  goTeachers() { wx.redirectTo({ url: '/pages/student/teachers/index' }); },
  goCourses() { wx.redirectTo({ url: '/pages/student/bookings/index' }); },
  goReceipts() { wx.redirectTo({ url: '/pages/student/receipts/index' }); }
});
