'use strict';
const { callCloud } = require('../../../utils/request');
Page({
  data: {
    activeTab: 'pools', activePool: 'unclassified',
    poolList: [], poolCounts: { real: 0, demo: 0, unclassified: 0, archived: 0 },
    compList: [], logs: [], filteredLogs: [], logKeyword: '', logModule: 'all', expandedLogId: ''
  },
  onLoad(opts) {
    if (opts && opts.tab) this.setData({ activeTab: opts.tab });
    if (opts && opts.pool) this.setData({ activeTab: 'pools', activePool: opts.pool });
  },
  onShow() { this.loadAll(); },
  switchTab(e) { this.setData({ activeTab: e.currentTarget.dataset.tab }); this.loadAll(); },
  switchPool(e) { this.setData({ activePool: e.currentTarget.dataset.pool }, () => this.loadPools()); },
  loadAll() { this.loadPools(); this.loadComp(); this.loadLogs(); },
  loadPools() {
    callCloud('dataService', { action: 'listPoolRecords', pool: this.data.activePool }).then((res) => {
      if (res && res.ok) this.setData({ poolList: res.data || [], poolCounts: res.counts || this.data.poolCounts });
    });
  },
  loadComp() {
    callCloud('dataService', { action: 'listCompensationRequests' }).then((res) => {
      if (res && res.ok) this.setData({ compList: res.data || [] });
    });
  },
  loadLogs() {
    callCloud('dataService', { action: 'listOperationLogs' }).then((res) => {
      if (res && res.ok) this.setData({ logs: res.data || [] }, () => this.filterLogs());
    });
  },
  onLogSearch(e) { this.setData({ logKeyword: e.detail.value || '' }, () => this.filterLogs()); },
  onLogModule(e) { this.setData({ logModule: e.currentTarget.dataset.mod }, () => this.filterLogs()); },
  filterLogs() {
    const kw = (this.data.logKeyword || '').trim().toLowerCase();
    const mod = this.data.logModule;
    const filteredLogs = this.data.logs.filter((l) => {
      if (mod !== 'all' && l.module !== mod) return false;
      if (kw && !String(l.summary || '').toLowerCase().includes(kw) && !String(l.action || '').toLowerCase().includes(kw) && !String(l.targetId || '').toLowerCase().includes(kw)) return false;
      return true;
    });
    this.setData({ filteredLogs });
  },
  toggleDiff(e) {
    const id = e.currentTarget.dataset.id;
    this.setData({ expandedLogId: this.data.expandedLogId === id ? '' : id });
  },
  migratePool(e) {
    const { id, target } = e.currentTarget.dataset;
    callCloud('dataService', { action: 'migrateRecordPool', recordId: id, targetPool: target }).then(() => {
      wx.showToast({ title: '已迁移分类', icon: 'success' }); this.loadPools(); this.loadLogs();
    });
  },
  deletePoolRec(e) {
    callCloud('dataService', { action: 'deletePoolRecord', recordId: e.currentTarget.dataset.id }).then(() => {
      wx.showToast({ title: '已删除', icon: 'none' }); this.loadPools(); this.loadLogs();
    });
  },
  approveComp(e) {
    callCloud('dataService', { action: 'approveCompensationRequest', requestId: e.currentTarget.dataset.id }).then(() => {
      wx.showToast({ title: '已通过并授予额度', icon: 'success' }); this.loadComp(); this.loadLogs();
    });
  },
  rejectComp(e) {
    callCloud('dataService', { action: 'rejectCompensationRequest', requestId: e.currentTarget.dataset.id, reason: '暂不符合补偿条件' }).then(() => {
      wx.showToast({ title: '已驳回', icon: 'none' }); this.loadComp(); this.loadLogs();
    });
  },
  undoLog(e) {
    callCloud('dataService', { action: 'undoOperation', logId: e.currentTarget.dataset.id }).then(() => {
      wx.showToast({ title: '已撤销操作', icon: 'none' }); this.loadLogs();
    });
  },
  exportCsv() {
    let csv = '';
    if (this.data.activeTab === 'pools') {
      const header = '编号,模块,分类归属,标题,摘要\n';
      const rows = (this.data.poolList || []).map(r => [r.recordId || r.docId || '', r.module || '', r.classificationPool || '', String(r.title || '').replace(/,/g, ' '), String(r.summary || '').replace(/,/g, ' ')].join(',')).join('\n');
      csv = '\uFEFF' + header + rows;
    } else {
      const header = '编号,模块,操作,操作人,摘要\n';
      const rows = (this.data.logs || []).map(l => [l.logId, l.module || '', l.action || '', l.actorName || '', String(l.summary || '').replace(/,/g, ' ')].join(',')).join('\n');
      csv = '\uFEFF' + header + rows;
    }
    wx.setClipboardData({
      data: csv,
      success: () => wx.showToast({ title: '已复制 UTF-8 BOM CSV', icon: 'success' })
    });
  }
});
