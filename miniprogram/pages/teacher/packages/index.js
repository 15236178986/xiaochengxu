'use strict';
const { callCloud } = require('../../../utils/request');
Page({
  data: { students: [], requests: [] },
  onShow() { this.load(); },
  load() {
    callCloud('studentService', { action: 'listStudents' }).then((res) => {
      if (res && res.ok) this.setData({ students: res.data || [] });
    });
    callCloud('bookingService', { action: 'listBookings' }).then((res) => {
      const list = ((res && res.data) || []).filter(b => b.status === 'pending_teacher');
      this.setData({ requests: list });
    });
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
  toggleConverted(e) {
    const { id, conv } = e.currentTarget.dataset;
    callCloud('teacherService', { action: 'toggleConversionStatus', studentId: id, converted: !conv }).then(() => {
      wx.showToast({ title: !conv ? '已标记为正式学员' : '已撤销转化', icon: 'success' }); this.load();
    });
  },
  applyComp(e) {
    const { id, name } = e.currentTarget.dataset;
    callCloud('teacherService', { action: 'submitCompensationRequest', studentId: id, studentName: name, hours: 1, reason: '老师端申请补课 1 节' }).then(() => {
      wx.showToast({ title: '补课申请已提交', icon: 'success' });
    });
  }
});
