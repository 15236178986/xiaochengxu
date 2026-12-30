'use strict';
const { callCloud } = require('../../../utils/request');

Page({
  data: { list: [], keyword: '', trialUnlocked: true },
  onShow() { this.loadList(); },
  loadList() {
    callCloud('teacherService', { action: 'listTeachers', keyword: this.data.keyword }).then((res) => {
      if (res && res.ok) this.setData({ list: res.data || [] });
    });
  },
  onSearch(e) {
    this.setData({ keyword: e.detail.value });
    this.loadList();
  },
  openTeacher(e) {
    wx.navigateTo({ url: `/pages/student/teacher-detail/index?teacherId=${e.currentTarget.dataset.id}` });
  },
  goCourses() { wx.redirectTo({ url: '/pages/student/bookings/index' }); },
  goReplays() { wx.redirectTo({ url: '/pages/student/replays/index' }); },
  goReceipts() { wx.redirectTo({ url: '/pages/student/receipts/index' }); }
});
