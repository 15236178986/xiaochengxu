const { callCloud, ensureRole, isRealAdmin, PKG_STATUS_MAP } = require('../../../utils/api');

Page({
  data: {
    isRealAdmin: false,
    packages: [],
    statusMap: PKG_STATUS_MAP
  },
  onShow() {
    if (!ensureRole('student')) return;
    this.setData({ isRealAdmin: isRealAdmin() });
    this.loadData();
  },
  async loadData() {
    const res = await callCloud('student', { action: 'listMyPackages' });
    if (res.ok) {
      this.setData({ packages: res.packages || [] });
    }
  },
  goTeacher(e) {
    wx.navigateTo({ url: `/pages/student/detail/index?teacherId=${e.currentTarget.dataset.id}` });
  },
  goNav(e) {
    wx.reLaunch({ url: e.currentTarget.dataset.url });
  },
  onBackToAdmin() {
    getApp().switchViewRole('admin');
  },
});
