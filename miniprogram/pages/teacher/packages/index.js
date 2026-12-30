'use strict';
const { callCloud } = require('../../../utils/request');

Page({
  data: { students: [] },
  onShow() { this.loadData(); },
  goWorkspace() { wx.redirectTo({ url: '/pages/teacher/workspace/index' }); },
  goProfile() { wx.redirectTo({ url: '/pages/teacher/profile/index' }); },
  loadData() {
    callCloud('bookingService', { action: 'listBookings' }).then((res) => {
      if (!res || !res.ok) return;
      const map = {};
      (res.data || []).forEach((b) => {
        if (!map[b.studentId]) {
          map[b.studentId] = { studentId: b.studentId, name: b.studentId, totalLessons: 0, converted: Boolean(b.converted) };
        }
        map[b.studentId].totalLessons += 1;
      });
      this.setData({ students: Object.values(map) });
    });
  },
  toggleConverted(e) {
    const studentId = e.currentTarget.dataset.id;
    const next = !e.currentTarget.dataset.conv;
    callCloud('teacherService', { action: 'toggleConversionStatus', studentId, converted: next }).then((res) => {
      wx.showToast({ title: res && res.ok ? (next ? '已标记已转化' : '已撤销转化') : (res.error || '操作失败'), icon: 'none' });
      if (res && res.ok) {
        const students = this.data.students.map((s) => (s.studentId === studentId ? Object.assign({}, s, { converted: next }) : s));
        this.setData({ students });
      }
    });
  },
  applyComp(e) {
    callCloud('teacherService', {
      action: 'submitCompensationRequest',
      studentId: e.currentTarget.dataset.id,
      hours: 1,
      reason: '网络波动申请补课'
    }).then((res) => {
      wx.showToast({ title: res && res.ok ? '已提交补课申请' : (res.error || '提交失败'), icon: 'none' });
    });
  }
});
