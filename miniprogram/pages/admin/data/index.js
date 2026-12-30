'use strict';
const { callCloud } = require('../../../utils/request');
const h = require('../../../utils/helpers');

Page({
  data: {
    dataMode: 'demo',
    activeTab: 'pools',
    overview: {},
    compList: [],
    logs: []
  },
  onLoad(query) {
    if (query.tab === 'comp' || query.tab === 'logs') {
      this.setData({ activeTab: query.tab });
    }
  },
  onShow() {
    const app = getApp();
    this.setData({ dataMode: app.globalData.dataMode || 'demo' });
    this.refreshAll();
  },
  switchTab(e) {
    this.setData({ activeTab: e.currentTarget.dataset.tab });
  },
  switchMode(e) {
    const mode = e.currentTarget.dataset.mode;
    const app = getApp();
    if (app.setDataMode(mode)) {
      this.setData({ dataMode: mode });
      this.refreshAll();
    }
  },
  refreshAll() {
    callCloud('dataService', { action: 'getOverview' }).then((res) => {
      if (res && res.ok) this.setData({ overview: res });
    });
    callCloud('dataService', { action: 'listCompensationRequests' }).then((res) => {
      if (res && res.ok) this.setData({ compList: res.data || [] });
    });
    callCloud('dataService', { action: 'listOperationLogs' }).then((res) => {
      if (res && res.ok) this.setData({ logs: res.data || [] });
    });
  },
  scan() {
    callCloud('dataService', { action: 'scanUnclassified' }).then((res) => {
      wx.showToast({ title: res && res.ok ? '已完成核对' : '核对失败', icon: 'none' });
    });
  },
  approveComp(e) {
    callCloud('dataService', { action: 'approveCompensationRequest', requestId: e.currentTarget.dataset.id }).then((res) => {
      wx.showToast({ title: res && res.ok ? '已发放补偿试课额度' : (res.error || '操作失败'), icon: 'none' });
      if (res && res.ok) this.refreshAll();
    });
  },
  rejectComp(e) {
    callCloud('dataService', { action: 'rejectCompensationRequest', requestId: e.currentTarget.dataset.id, reason: '暂不符合补课条件' }).then((res) => {
      wx.showToast({ title: res && res.ok ? '已驳回申请' : (res.error || '操作失败'), icon: 'none' });
      if (res && res.ok) this.refreshAll();
    });
  },
  undoLog(e) {
    callCloud('dataService', { action: 'undoOperation', logId: e.currentTarget.dataset.id }).then((res) => {
      wx.showToast({ title: res && res.ok ? '已撤销该操作' : (res.error || '撤销失败'), icon: 'none' });
      if (res && res.ok) this.refreshAll();
    });
  },
  exportCsv() {
    const headers = ['操作人', '操作类型', '对象类型', '对象编号', '时间'];
    const rows = (this.data.logs || []).map((l) => [l.actorName, l.action, l.targetType, l.targetId, l.createdAt]);
    const csv = h.formatCsvWithBom(headers, rows);
    const fs = wx.getFileSystemManager();
    const filePath = `${wx.env.USER_DATA_PATH}/qingban-records.csv`;
    fs.writeFile({
      filePath,
      data: csv,
      encoding: 'utf8',
      success: () => {
        if (wx.shareFileMessage) {
          wx.shareFileMessage({
            filePath,
            fail: () => {
              wx.setClipboardData({ data: csv });
              wx.showToast({ title: '已复制 CSV 内容', icon: 'none' });
            }
          });
        } else {
          wx.setClipboardData({ data: csv });
          wx.showToast({ title: '已复制 CSV 内容', icon: 'none' });
        }
      },
      fail: () => {
        wx.setClipboardData({ data: csv });
        wx.showToast({ title: '已复制 CSV 内容', icon: 'none' });
      }
    });
  }
});
