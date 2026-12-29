'use strict';

const { callCloud } = require('../../../utils/request');

const TABS = [
  { key: 'studentOrders', label: '学生订单' },
  { key: 'teacherOrders', label: '教师订单' },
  { key: 'studentCourses', label: '学生课程' },
  { key: 'teacherCourses', label: '教师课程' }
];

Page({
  data: {
    tabs: TABS,
    pageType: 'studentOrders',
    dataMode: 'real',
    summary: {},
    categoryStats: {},
    currentStats: {},
    rows: [],
    studentRows: [],
    teacherRows: [],
    query: '',
    page: 1,
    pageSize: 20,
    total: 0,
    totalPages: 0,
    loading: false,
    loadingMore: false,
    exporting: false,
    scanning: false,
    requestSeq: 0,
    showDetail: false,
    detail: null,
    showStudentDetail: false,
    studentDetail: null
  },

  onShow() {
    this.loadData(true);
  },

  async loadData(reset) {
    if (!reset && (this.data.loading || this.data.loadingMore)) return;
    const page = reset ? 1 : this.data.page + 1;
    const pageType = this.data.pageType;
    const query = this.data.query;
    const requestSeq = this.data.requestSeq + 1;
    this.setData({
      requestSeq,
      ...(reset ? { loading: true, loadingMore: false } : { loadingMore: true })
    });

    try {
      const result = await callCloud('dataService', {
        action: 'getDataCenter',
        pageType,
        page,
        pageSize: this.data.pageSize,
        query
      });
      if (requestSeq !== this.data.requestSeq) return;
      if (pageType !== this.data.pageType || query !== this.data.query) return;
      if (!result || !result.ok) {
        wx.showToast({ title: (result && result.message) || '数据读取失败', icon: 'none' });
        if (reset) this.setData({ rows: [], total: 0, totalPages: 0 });
        return;
      }
      this.setData({
        dataMode: 'real',
        summary: result.summary || {},
        categoryStats: result.categoryStats || {},
        currentStats: (result.categoryStats && result.categoryStats[pageType]) || {},
        rows: reset ? (result.rows || []) : this.data.rows.concat(result.rows || []),
        studentRows: result.studentRows || [],
        teacherRows: result.teacherRows || [],
        page: result.page || page,
        total: result.total || 0,
        totalPages: result.totalPages || 0
      });
    } catch (error) {
      wx.showToast({ title: error.message || '数据读取失败', icon: 'none' });
    } finally {
      if (requestSeq === this.data.requestSeq) {
        this.setData({ loading: false, loadingMore: false });
      }
    }
  },

  onSelectTab(event) {
    const pageType = event.currentTarget.dataset.key;
    if (!TABS.some(tab => tab.key === pageType)) return;
    this.setData({ pageType }, () => this.loadData(true));
  },

  onSearchInput(event) {
    this.setData({ query: event.detail.value || '' });
  },

  onSearch() {
    this.loadData(true);
  },

  onClearSearch() {
    this.setData({ query: '' }, () => this.loadData(true));
  },

  onReachBottom() {
    if (this.data.page < this.data.totalPages) this.loadData(false);
  },

  async onOpenDetail(event) {
    const bookingId = event.currentTarget.dataset.id;
    if (!bookingId) return;
    wx.showLoading({ title: '读取详情' });
    try {
      const result = await callCloud('dataService', { action: 'getBookingDetail', bookingId });
      if (!result || !result.ok) {
        wx.showToast({ title: (result && result.message) || '详情读取失败', icon: 'none' });
        return;
      }
      this.setData({ detail: result.data, showDetail: true });
    } catch (error) {
      wx.showToast({ title: error.message || '详情读取失败', icon: 'none' });
    } finally {
      wx.hideLoading();
    }
  },

  onCloseDetail() {
    this.setData({ detail: null, showDetail: false });
  },

  async onOpenStudent(event) {
    const studentId = event.currentTarget.dataset.id;
    if (!studentId) return;
    wx.showLoading({ title: '读取学员资料' });
    try {
      const result = await callCloud('dataService', { action: 'getStudentPanelData', studentId });
      if (!result || !result.ok) {
        wx.showToast({ title: (result && result.message) || '学员详情读取失败', icon: 'none' });
        return;
      }
      this.setData({ studentDetail: result, showStudentDetail: true });
    } catch (error) {
      wx.showToast({ title: error.message || '学员详情读取失败', icon: 'none' });
    } finally {
      wx.hideLoading();
    }
  },

  onCloseStudent() {
    this.setData({ studentDetail: null, showStudentDetail: false });
  },

  onOpenStudentProfile(event) {
    const id = event.currentTarget.dataset.id;
    wx.navigateTo({ url: '/pages/admin/student-profile/index?id=' + encodeURIComponent(id) });
  },

  onOpenStudentOrders(event) {
    const id = event.currentTarget.dataset.id;
    wx.navigateTo({ url: '/pages/admin/student-packages/index?id=' + encodeURIComponent(id) });
  },

  onOpenStudentCourses(event) {
    const id = event.currentTarget.dataset.id;
    wx.navigateTo({ url: '/pages/admin/student-bookings/index?id=' + encodeURIComponent(id) });
  },

  onOpenTeacherManagement(event) {
    const id = event.currentTarget.dataset.id;
    wx.navigateTo({ url: '/pages/admin/teachers/index?teacherId=' + encodeURIComponent(id) });
  },

  onOpenTeacherData(event) {
    const id = event.currentTarget.dataset.id;
    wx.navigateTo({ url: '/pages/admin/teacher-courses/index?id=' + encodeURIComponent(id) });
  },

  onOpenTeacherProfile(event) {
    const id = event.currentTarget.dataset.id;
    wx.navigateTo({ url: '/pages/admin/teacher-profile/index?id=' + encodeURIComponent(id) });
  },

  async onExport() {
    if (this.data.exporting) return;
    this.setData({ exporting: true });
    wx.showLoading({ title: '生成Excel' });
    try {
      const result = await callCloud('dataService', {
        action: 'exportDataCenterXlsx',
        pageType: this.data.pageType,
        query: this.data.query
      });
      if (!result || !result.ok || !result.fileID) {
        throw new Error((result && result.message) || '未生成Excel文件');
      }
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
  },

  async onScanUnclassified() {
    if (this.data.scanning) return;
    this.setData({ scanning: true });
    wx.showLoading({ title: '只读盘点' });
    try {
      const result = await callCloud('dataService', { action: 'scanUnclassified' });
      if (!result || !result.ok) throw new Error((result && result.message) || '盘点失败');
      const summary = result.summary || {};
      const lines = Object.keys(summary).map(key => {
        const item = summary[key];
        return key + '：总数 ' + item.total + '，缺少数据模式 ' + item.missingDataMode + '，缺少删除标记 ' + item.missingSoftDeleteFlag;
      });
      wx.showModal({
        title: '只读盘点结果',
        content: lines.join('\n') || '没有发现记录',
        showCancel: false
      });
    } catch (error) {
      wx.showToast({ title: error.message || '盘点失败', icon: 'none' });
    } finally {
      wx.hideLoading();
      this.setData({ scanning: false });
    }
  },

  onOpenOperationLogs() {
    wx.navigateTo({ url: '/pages/admin/operation-log/index' });
  },

  noop() {}
});
