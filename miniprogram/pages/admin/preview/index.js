'use strict';
const { callCloud } = require('../../../utils/request');
Page({
  data: {
    dataMode: 'demo',
    stats: { activeTeachers: 0, pendingReviewTeachers: 0, pendingComplaints: 0, pendingCompensations: 0, unclassifiedCount: 0, operationLogCount: 0 }
  },
  onShow() {
    const app = getApp();
    const gd = (app && app.globalData) || {};
    if (gd.dataMode === 'real' && gd.sessionReady && gd.loginAllowed === false && !gd.isRealAdmin) {
      wx.reLaunch({ url: '/pages/auth/index' });
      return;
    }
    this.setData({ dataMode: gd.dataMode || 'demo' });
    this.loadStats();
  },
  loadStats() {
    callCloud('dataService', { action: 'getOverview' }).then((res) => {
      if (res && res.ok) {
        this.setData({
          stats: {
            activeTeachers: res.activeTeachers || 0,
            pendingReviewTeachers: res.pendingReviewTeachers || 0,
            pendingComplaints: res.pendingComplaints || 0,
            pendingCompensations: res.pendingCompensations || 0,
            unclassifiedCount: res.unclassifiedCount || 0,
            operationLogCount: res.operationLogCount || 0
          }
        });
      }
    });
  },
  goAccounts() { wx.navigateTo({ url: '/pages/admin/accounts/index' }); },
  goTeachersNormal() { wx.navigateTo({ url: '/pages/admin/teachers/index?tab=normal' }); },
  goTeachersReview() { wx.navigateTo({ url: '/pages/admin/teachers/index?tab=review' }); },
  goStudents() { wx.navigateTo({ url: '/pages/admin/students/index' }); },
  goComplaints() { wx.navigateTo({ url: '/pages/admin/data/index?tab=complaints' }); },
  goData() { wx.navigateTo({ url: '/pages/admin/data/index' }); },
  goDataComp() { wx.navigateTo({ url: '/pages/admin/data/index?tab=comp' }); },
  goDataLogs() { wx.navigateTo({ url: '/pages/admin/data/index?tab=logs' }); },
  goDataUnclassified() { wx.navigateTo({ url: '/pages/admin/data/index?pool=unclassified' }); }
});
