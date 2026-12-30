'use strict';
const { callCloud } = require('../../../utils/request');
const { statusLabel } = require('../../../utils/labels');
Page({
  data: {
    activeTab: 'pools', activePool: 'unclassified',
    poolList: [], poolCounts: { real: 0, demo: 0, unclassified: 0, archived: 0 },
    compList: [], complaints: [],
    logs: [], filteredLogs: [], logKeyword: '', logModule: 'all', expandedLogId: '',
    config: { autoConfirmHours: 48, cancelThresholdHours: 24, courtesyLimitHours: 2, trialCap: 6, wecomQrUrl: '' },
    rejectModal: null, rejectReason: '',
    replyModal: null, replyText: ''
  },
  onLoad(opts) {
    if (opts && opts.tab) this.setData({ activeTab: opts.tab });
    if (opts && opts.pool) this.setData({ activeTab: 'pools', activePool: opts.pool });
  },
  onShow() { this.loadAll(); },
  switchTab(e) { this.setData({ activeTab: e.currentTarget.dataset.tab }); this.loadAll(); },
  switchPool(e) { this.setData({ activePool: e.currentTarget.dataset.pool }, () => this.loadPools()); },
  loadAll() { this.loadPools(); this.loadComp(); this.loadComplaints(); this.loadLogs(); this.loadConfig(); },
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
  loadComplaints() {
    callCloud('complaintService', { action: 'listComplaints' }).then((res) => {
      if (res && res.ok) {
        this.setData({ complaints: (res.data || []).map((c) => Object.assign({}, c, { statusLabel: c.statusLabel || statusLabel(c.status) })) });
      }
    });
  },
  loadLogs() {
    callCloud('dataService', { action: 'listOperationLogs' }).then((res) => {
      if (res && res.ok) this.setData({ logs: res.data || [] }, () => this.filterLogs());
    });
  },
  loadConfig() {
    callCloud('dataService', { action: 'getConfig' }).then((res) => {
      if (res && res.ok && res.data) this.setData({ config: res.data });
    });
  },
  onConfigInput(e) {
    const key = e.currentTarget.dataset.key;
    this.setData({ ['config.' + key]: e.detail.value });
  },
  saveConfig() {
    const c = this.data.config;
    callCloud('dataService', {
      action: 'updateConfig',
      config: {
        autoConfirmHours: Number(c.autoConfirmHours || 48),
        cancelThresholdHours: Number(c.cancelThresholdHours || 24),
        courtesyLimitHours: Number(c.courtesyLimitHours || 2),
        trialCap: Number(c.trialCap || 6),
        wecomQrUrl: String(c.wecomQrUrl || '').trim()
      }
    }).then((res) => {
      if (!res || !res.ok) { wx.showToast({ title: (res && res.error) || '保存失败', icon: 'none' }); return; }
      this.setData({ config: res.data || this.data.config });
      wx.showToast({ title: '系统配置已保存', icon: 'success' });
      this.loadLogs();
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
    callCloud('dataService', { action: 'migrateRecordPool', recordId: id, targetPool: target }).then((res) => {
      if (!res || !res.ok) { wx.showToast({ title: (res && res.error) || '迁移失败', icon: 'none' }); return; }
      wx.showToast({ title: '已迁移分类', icon: 'success' }); this.loadPools(); this.loadLogs();
    });
  },
  deletePoolRec(e) {
    const id = e.currentTarget.dataset.id;
    wx.showModal({
      title: '确认删除记录',
      content: '确定删除该条记录？删除后可在操作记录中撤销。',
      success: (m) => {
        if (!m.confirm) return;
        callCloud('dataService', { action: 'deletePoolRecord', recordId: id }).then((res) => {
          if (!res || !res.ok) { wx.showToast({ title: (res && res.error) || '删除失败', icon: 'none' }); return; }
          wx.showToast({ title: '已删除', icon: 'none' }); this.loadPools(); this.loadLogs();
        });
      }
    });
  },
  approveComp(e) {
    callCloud('dataService', { action: 'approveCompensationRequest', requestId: e.currentTarget.dataset.id }).then((res) => {
      if (!res || !res.ok) { wx.showToast({ title: (res && res.error) || '操作失败', icon: 'none' }); return; }
      wx.showToast({ title: '已通过并授予额度', icon: 'success' }); this.loadComp(); this.loadLogs();
    });
  },
  rejectComp(e) { this.setData({ rejectModal: e.currentTarget.dataset.id, rejectReason: '' }); },
  closeReject() { this.setData({ rejectModal: null, rejectReason: '' }); },
  onRejectInput(e) { this.setData({ rejectReason: e.detail.value || '' }); },
  confirmRejectComp() {
    const reason = (this.data.rejectReason || '').trim();
    if (!reason) { wx.showToast({ title: '请填写驳回原因', icon: 'none' }); return; }
    callCloud('dataService', { action: 'rejectCompensationRequest', requestId: this.data.rejectModal, reason }).then((res) => {
      if (!res || !res.ok) { wx.showToast({ title: (res && res.error) || '驳回失败', icon: 'none' }); return; }
      wx.showToast({ title: '已驳回', icon: 'none' }); this.closeReject(); this.loadComp(); this.loadLogs();
    });
  },
  openReplyModal(e) { this.setData({ replyModal: e.currentTarget.dataset.id, replyText: '' }); },
  closeReplyModal() { this.setData({ replyModal: null, replyText: '' }); },
  onReplyText(e) { this.setData({ replyText: e.detail.value || '' }); },
  confirmReplyComplaint() {
    const adminReply = (this.data.replyText || '').trim();
    if (!adminReply) { wx.showToast({ title: '请填写处理回复', icon: 'none' }); return; }
    callCloud('complaintService', { action: 'handleComplaint', complaintId: this.data.replyModal, status: 'resolved', adminReply }).then((res) => {
      if (!res || !res.ok) { wx.showToast({ title: (res && res.error) || '处理失败', icon: 'none' }); return; }
      wx.showToast({ title: '已处理反馈', icon: 'success' }); this.closeReplyModal(); this.loadComplaints(); this.loadLogs();
    });
  },
  undoLog(e) {
    callCloud('dataService', { action: 'undoOperation', logId: e.currentTarget.dataset.id }).then((res) => {
      if (!res || !res.ok) { wx.showToast({ title: (res && res.error) || '撤销失败', icon: 'none' }); return; }
      wx.showToast({ title: '已撤销操作', icon: 'none' }); this.loadAll();
    });
  },
  noop() {},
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
      success: () => wx.showToast({ title: '已复制 CSV 内容到剪贴板', icon: 'success' })
    });
  }
});
