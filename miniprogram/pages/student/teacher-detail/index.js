'use strict';
const { callCloud } = require('../../../utils/request');

Page({
  data: { teacherId: '', teacher: null },
  onLoad(query) {
    this.setData({ teacherId: query.teacherId || query.id || '' });
  },
  onShow() { if (this.data.teacherId) this.loadDetail(); },
  loadDetail() {
    callCloud('teacherService', { action: 'getTeacherDetail', teacherId: this.data.teacherId }).then((res) => {
      if (res && res.ok && res.data && res.data.teacher) {
        this.setData({ teacher: res.data.teacher });
      }
    });
  },
  requestTrial() {
    const t = this.data.teacher;
    callCloud('bookingService', {
      action: 'requestBooking',
      teacherId: t.teacherId,
      subject: (t.subjects && t.subjects[0]) || '学科辅导',
      type: 'trial',
      preferredTime: t.availableSlots || '近期晚上'
    }).then((res) => {
      wx.showToast({ title: res && res.ok ? '已发送试课申请' : (res.error || '申请失败'), icon: 'none' });
    });
  }
});
