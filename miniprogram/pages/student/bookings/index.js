'use strict';
const { callCloud } = require('../../../utils/request');

Page({
  data: { courses: [], compensationCredits: 0, converted: false, bookModal: null, bookDate: '', bookSlot: '19:00-20:00' },
  onShow() { this.loadData(); },
  goTeachers() { wx.redirectTo({ url: '/pages/student/teachers/index' }); },
  goReplays() { wx.redirectTo({ url: '/pages/student/replays/index' }); },
  goReceipts() { wx.redirectTo({ url: '/pages/student/receipts/index' }); },
  resolveStudentId() {
    const app = getApp();
    const gd = (app && app.globalData) || {};
    const sid = gd.studentId || (gd.userRole === 'student' ? gd.userId : '') || gd.userId || '';
    if (sid) return sid;
    return gd.dataMode === 'demo' ? 'stu_demo_001' : '';
  },
  loadData() {
    const studentId = this.resolveStudentId();
    if (!studentId) {
      wx.showToast({ title: '未获取到学生身份，请先激活账号', icon: 'none' });
      return;
    }
    callCloud('studentService', { action: 'getStudentDetail', studentId }).then((res) => {
      if (!res || !res.ok || !res.data) return;
      const stu = res.data.student || {};
      const converted = Boolean(stu.converted);
      const packages = (res.data.packages || []).map((p) => {
        const rem = Number(p.remainingLessons || 0);
        const canBook = converted && !p.frozen && rem > 0;
        return Object.assign({}, p, {
          usedLessons: p.usedLessons !== undefined ? p.usedLessons : Math.max(0, Number(p.totalLessons || 0) - rem),
          canBook,
          badgeText: converted ? (rem > 0 ? '正式学员' : '课时已用完') : '待转化'
        });
      });
      this.setData({ courses: packages, converted, compensationCredits: Number(stu.compensationCredits || 0) });
    });
  },
  bookRegular(e) {
    const item = e.currentTarget.dataset.item;
    if (!item.canBook) {
      wx.showToast({ title: !this.data.converted ? '尚未转化为正式学员' : '当前剩余课时不足', icon: 'none' });
      return;
    }
    this.setData({ bookModal: item, bookDate: '', bookSlot: '19:00-20:00' });
  },
  closeBook() { this.setData({ bookModal: null }); },
  noop() {},
  onBookDate(e) { this.setData({ bookDate: e.detail.value }); },
  onBookSlot(e) { this.setData({ bookSlot: e.detail.value || '' }); },
  confirmBookRegular() {
    const item = this.data.bookModal;
    if (!item) return;
    if (!this.data.bookDate) { wx.showToast({ title: '请选择期望日期', icon: 'none' }); return; }
    const preferredTime = (this.data.bookDate + ' ' + (this.data.bookSlot || '19:00-20:00')).trim();
    callCloud('bookingService', {
      action: 'requestBooking',
      teacherId: item.teacherId,
      subject: item.subject,
      type: 'regular',
      preferredTime
    }).then((res) => {
      if (!res || !res.ok) { wx.showToast({ title: (res && res.error) || '暂不可预约正课', icon: 'none' }); return; }
      wx.showToast({ title: '已发起约课申请', icon: 'success' });
      this.closeBook();
    });
  }
});
