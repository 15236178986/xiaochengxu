const { callCloud, ensureRole, isRealAdmin, canWriteTeacherActions, PKG_STATUS_MAP } = require('../../../utils/api');

Page({
  data: {
    isRealAdmin: false,
    isDemoPreview: false,
    canWriteTeacherActions: false,
    packages: [],
    statusMap: PKG_STATUS_MAP
  },
  onShow() {
    if (!ensureRole('teacher')) return;
    const adminPreview = isRealAdmin();
    const app = getApp();
    const isDemoPreview = adminPreview && app.globalData.dataMode === 'demo';
    this.setData({ isRealAdmin: adminPreview, isDemoPreview, canWriteTeacherActions: canWriteTeacherActions() });
    this.loadData();
  },
  async loadData() {
    const res = await callCloud('teacher', { action: 'listPackages' });
    if (res.ok) {
      this.setData({ packages: res.packages || [] });
    }
  },
  onRequestClose(e) { if (!this.data.canWriteTeacherActions) return;
    const id = e.currentTarget.dataset.id;
    wx.showModal({
      title: '提交结单申请',
      content: '确认该学员课时包已全部消课且无待确认课程？提交后等待管理员确认结单。',
      success: async (m) => {
        if (!m.confirm) return;
        const res = await callCloud('teacher', { action: 'requestClosePackage', packageId: id });
        if (res.ok) {
          wx.showToast({ title: '已提交结单', icon: 'success' });
          this.loadData();
        }
      }
    });
  },
  goNav(e) {
    wx.reLaunch({ url: e.currentTarget.dataset.url });
  },
  onBackToAdmin() {
    getApp().switchViewRole('admin');
  },
});
