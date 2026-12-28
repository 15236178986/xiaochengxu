const { callCloud } = require('../../../utils/request');
Page({
  data: { dataMode: 'demo', overview: {}, logs: [] },
  onShow() { this.setData({ dataMode: getApp().globalData.dataMode }); this.load(); },
  switchMode(e) {
    getApp().setDataMode(e.currentTarget.dataset.mode);
    this.setData({ dataMode: getApp().globalData.dataMode });
    this.load();
  },
  load() {
    callCloud('dataService', { action: 'getOverview' }).then((res) => {
      if (res && res.ok) this.setData({ overview: res.categories || {} });
    });
    callCloud('dataService', { action: 'listOperationLogs' }).then((res) => {
      if (res && res.ok) this.setData({ logs: res.data || [] });
    });
  },
  scan() {
    callCloud('dataService', { action: 'scanUnclassified' }).then(() => {
      wx.showToast({ title: '已完成只读盘点', icon: 'success' });
    });
  }
});