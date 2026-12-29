'use strict';

const { callCloud } = require('../../../utils/request');

Page({
  data: {
    dataMode: 'demo',
    activeViewRole: 'admin',
    isRealAdmin: false,
    userName: '',
    stats: { pendingReceipts: 0, pendingComplaints: 0, studentCount: 0, teacherCount: 0 }
  },

  onShow() {
    const app = getApp();
    this.setData({
      dataMode: app.globalData.dataMode,
      activeViewRole: app.globalData.activeViewRole,
      isRealAdmin: app.globalData.isRealAdmin,
      userName: app.globalData.userName
    });
    this.loadOverview();
  },

  async loadOverview() {
    try {
      const result = await callCloud('dataService', { action: 'getOverview' });
      if (result && result.ok) {
        this.setData({
          stats: Object.assign({}, this.data.stats, {
            pendingComplaints: result.pendingComplaints || 0,
            studentCount: result.summary ? result.summary.studentCount || 0 : 0,
            teacherCount: result.summary ? result.summary.teacherCount || 0 : 0
          })
        });
      }
    } catch (error) {
      wx.showToast({ title: error.message || '总览数据读取失败', icon: 'none' });
    }
  },

  switchDataMode() {
    const app = getApp();
    if (!app.globalData.isRealAdmin) return wx.showToast({ title: '仅真实管理员可切换数据模式', icon: 'none' });
    const next = this.data.dataMode === 'demo' ? 'real' : 'demo';
    if (!app.setDataMode(next)) return wx.showToast({ title: '数据模式切换失败', icon: 'none' });
    this.setData({ dataMode: next }, () => this.loadOverview());
  },

  switchView(event) {
    const targetRole = event.currentTarget.dataset.role;
    getApp().switchViewRole(targetRole).then(ok => {
      if (!ok) wx.showToast({ title: '视角切换失败', icon: 'none' });
    });
  },

  goAccounts() { wx.navigateTo({ url: '/pages/admin/accounts/index' }); },
  goTeachers() { wx.navigateTo({ url: '/pages/admin/teachers/index' }); },
  goStudents() { wx.navigateTo({ url: '/pages/admin/students/index' }); },
  goData() { wx.navigateTo({ url: '/pages/admin/data/index' }); }
});
