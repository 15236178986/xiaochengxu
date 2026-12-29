'use strict';

const { callCloud } = require('../../../utils/request');

Page({
  data: {
    rows: [],
    query: '',
    page: 1,
    pageSize: 30,
    total: 0,
    totalPages: 0,
    loading: false,
    loadingMore: false,
    exporting: false,
    requestSeq: 0
  },

  onShow() {
    this.load(true);
  },

  async load(reset) {
    if (!reset && (this.data.loading || this.data.loadingMore)) return;
    const page = reset ? 1 : this.data.page + 1;
    const query = this.data.query;
    const requestSeq = this.data.requestSeq + 1;
    this.setData({
      requestSeq,
      ...(reset ? { loading: true, loadingMore: false } : { loadingMore: true })
    });
    try {
      const result = await callCloud('dataService', {
        action: 'listOperationLogs',
        page,
        pageSize: this.data.pageSize,
        query
      });
      if (requestSeq !== this.data.requestSeq || query !== this.data.query) return;
      if (!result || !result.ok) {
        wx.showToast({ title: (result && result.message) || '操作记录读取失败', icon: 'none' });
        if (reset) this.setData({ rows: [], total: 0, totalPages: 0 });
        return;
      }
      this.setData({
        rows: reset ? (result.rows || []) : this.data.rows.concat(result.rows || []),
        page: result.page || page,
        total: result.total || 0,
        totalPages: result.totalPages || 0
      });
    } catch (error) {
      wx.showToast({ title: error.message || '操作记录读取失败', icon: 'none' });
    } finally {
      if (requestSeq === this.data.requestSeq) this.setData({ loading: false, loadingMore: false });
    }
  },

  onSearchInput(event) {
    this.setData({ query: event.detail.value || '' });
  },

  onSearch() {
    this.load(true);
  },

  onClearSearch() {
    this.setData({ query: '' }, () => this.load(true));
  },

  onReachBottom() {
    if (this.data.page < this.data.totalPages) this.load(false);
  },

  async onExport() {
    if (this.data.exporting) return;
    this.setData({ exporting: true });
    wx.showLoading({ title: '生成操作记录Excel' });
    try {
      const result = await callCloud('dataService', {
        action: 'exportOperationLogsXlsx',
        query: this.data.query
      });
      if (!result || !result.ok || !result.fileID) throw new Error((result && result.message) || '未生成Excel文件');
      wx.cloud.downloadFile({
        fileID: result.fileID,
        success: download => wx.openDocument({
          filePath: download.tempFilePath,
          fileType: 'xlsx',
          showMenu: true,
          fail: () => wx.showToast({ title: '文件已生成，但打开失败', icon: 'none' })
        }),
        fail: () => wx.showToast({ title: '文件下载失败', icon: 'none' }),
        complete: () => {
          wx.hideLoading();
          this.setData({ exporting: false });
        }
      });
    } catch (error) {
      wx.hideLoading();
      this.setData({ exporting: false });
      wx.showModal({ title: '导出失败', content: error.message || '请稍后重试', showCancel: false });
    }
  }
});
