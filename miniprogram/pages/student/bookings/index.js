'use strict';
const { callCloud } = require('../../../utils/request');

Page({
  data: { courses: [], compensationCredits: 0 },
  onShow() { this.loadData(); },
  goTeachers() { wx.redirectTo({ url: '/pages/student/teachers/index' }); },
  goReplays() { wx.redirectTo({ url: '/pages/student/replays/index' }); },
  goReceipts() { wx.redirectTo({ url: '/pages/student/receipts/index' }); },
  loadData() {
    const app = getApp();
    const studentId = app.globalData.userId || 'stu_demo_001';
    callCloud('studentService', { action: 'getStudentDetail', studentId }).then((res) => {
      if (res && res.ok && res.data) {
        const stu = res.data.student || {};
        const packages = (res.data.packages || []).map((p) => Object.assign({}, p, {
          usedLessons: p.usedLessons !== undefined ? p.usedLessons : Math.max(0, Number(p.totalLessons || 0) - Number(p.remainingLessons || 0))
        }));
        this.setData({ courses: packages, compensationCredits: Number(stu.compensationCredits || 0) });
      }
    });
  },
  bookRegular(e) {
    const item = e.currentTarget.dataset.item;
    callCloud('bookingService', {
      action: 'requestBooking',
      teacherId: item.teacherId,
      subject: item.subject,
      type: 'regular',
      preferredTime: '近期约定时间'
    }).then((res) => {
      wx.showToast({ title: res && res.ok ? '已发起约课申请' : (res.error || '暂不可预约正课'), icon: 'none' });
    });
  }
});
