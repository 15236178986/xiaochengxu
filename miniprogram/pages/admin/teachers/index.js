'use strict';
const { callCloud } = require('../../../utils/request');

Page({
  data: { tab: 'normal', list: [] },
  onLoad(query) {
    if (query.tab === 'review') this.setData({ tab: 'review' });
  },
  onShow() { this.loadList(); },
  switchTab(e) {
    this.setData({ tab: e.currentTarget.dataset.tab });
    this.loadList();
  },
  loadList() {
    callCloud('teacherService', { action: 'listTeachers', tab: this.data.tab }).then((res) => {
      if (res && res.ok) this.setData({ list: res.data || [] });
    });
  },
  openCourses(e) {
    wx.navigateTo({ url: `/pages/admin/teacher-courses/index?teacherId=${e.currentTarget.dataset.id}` });
  },
  openProfile(e) {
    wx.navigateTo({ url: `/pages/admin/teacher-profile/index?teacherId=${e.currentTarget.dataset.id}` });
  }
});
