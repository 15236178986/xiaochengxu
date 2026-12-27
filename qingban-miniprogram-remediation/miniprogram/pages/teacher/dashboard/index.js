const { callCloud, ensureRole, isRealAdmin } = require('../../../utils/api');

Page({
  data: {
    isRealAdmin: false,
    teacher: null,
    stats: { pendingTeacher: 0, pendingConfirm: 0, activePackages: 0, trialCompleted: 0, conversionRate: 0, courtesyUsed: 0, teacherGiftQuota: 0, teacherGiftUsed: 0 },
    wecom: null
  },
  onShow() {
    if (!ensureRole('teacher')) return;
    this.setData({ isRealAdmin: isRealAdmin() });
    this.loadData();
  },
  async loadData() {
    const res = await callCloud('teacher', { action: 'getDashboard' });
    if (res.ok) {
      this.setData({
        teacher: res.teacher,
        stats: res.stats || this.data.stats,
        wecom: res.wecom || null
      });
    }
  },
  onCopyWecom() {
    if (!this.data.wecom) return;
    wx.setClipboardData({ data: this.data.wecom.inviteText });
  },
  goNav(e) {
    wx.reLaunch({ url: e.currentTarget.dataset.url });
  },
  onBackToAdmin() {
    getApp().switchViewRole('admin');
  },
});
