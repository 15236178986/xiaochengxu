const { callCloud } = require('../../../utils/request');
Page({
  data: { dataMode: 'demo', stats: { pendingReceipts: 1, pendingComplaints: 1 } },
  onShow() {
    this.setData({ dataMode: getApp().globalData.dataMode });
    callCloud('dataService', { action: 'getOverview' }).then((res) => {
      if (res && res.ok) this.setData({ 'stats.pendingComplaints': res.pendingComplaints || 0 });
    });
  },
  goAccounts() { wx.navigateTo({ url: '/pages/admin/accounts/index' }); },
  goTeachers() { wx.navigateTo({ url: '/pages/admin/teachers/index' }); },
  goStudents() { wx.navigateTo({ url: '/pages/admin/students/index' }); },
  goData() { wx.navigateTo({ url: '/pages/admin/data/index' }); }
});