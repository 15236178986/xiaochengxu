'use strict';
const { callCloud } = require('../../../utils/request');
Page({
  data: {
    tab: 'list',
    list: [],
    filtered: [],
    keyword: '',
    statusFilter: 'all',
    sortBy: 'default',
    selected: null
  },
  onShow() { this.load(); },
  switchTab(e) { this.setData({ tab: e.currentTarget.dataset.tab }, () => this.applyFilter()); },
  load() {
    callCloud('studentService', { action: 'listStudents' }).then((res) => {
      if (!res || !res.ok) {
        wx.showToast({ title: (res && res.error) || '加载失败', icon: 'none' });
        return;
      }
      this.setData({ list: res.data || [] }, () => this.applyFilter());
    });
  },
  onSearch(e) { this.setData({ keyword: e.detail.value || '' }, () => this.applyFilter()); },
  onStatusFilter(e) { this.setData({ statusFilter: e.currentTarget.dataset.status }, () => this.applyFilter()); },
  toggleSort() {
    const next = this.data.sortBy === 'default' ? 'hours_desc' : (this.data.sortBy === 'hours_desc' ? 'pending_desc' : 'default');
    this.setData({ sortBy: next }, () => this.applyFilter());
  },
  applyFilter() {
    const kw = (this.data.keyword || '').trim().toLowerCase();
    const sf = this.data.statusFilter;
    let filtered = this.data.list.filter((s) => {
      if (sf === 'converted' && !s.converted) return false;
      if (sf === 'trial' && s.converted) return false;
      if (sf === 'pending' && !(Number(s.pendingComplaintCount || 0) > 0 || Number(s.pendingConfirmCount || 0) > 0)) return false;
      if (kw && !String(s.name || '').toLowerCase().includes(kw) && !String(s.studentId || '').toLowerCase().includes(kw)) return false;
      return true;
    });
    if (this.data.sortBy === 'hours_desc') {
      filtered = filtered.slice().sort((a, b) => Number(b.regularHoursRemaining || 0) - Number(a.regularHoursRemaining || 0));
    } else if (this.data.sortBy === 'pending_desc') {
      filtered = filtered.slice().sort((a, b) => (Number(b.pendingComplaintCount || 0) + Number(b.pendingConfirmCount || 0)) - (Number(a.pendingComplaintCount || 0) + Number(a.pendingConfirmCount || 0)));
    }
    this.setData({ filtered });
  },
  openModal(e) { this.setData({ selected: e.currentTarget.dataset.item }); },
  closeModal() { this.setData({ selected: null }); },
  noop() {},
  quickRenew(e) {
    const id = e.currentTarget.dataset.id;
    callCloud('accountService', { action: 'renewAccount', accountId: id, days: 30 }).then((res) => {
      if (!res || !res.ok) { wx.showToast({ title: (res && res.error) || '续期失败', icon: 'none' }); return; }
      wx.showToast({ title: '已续期 +30 天', icon: 'success' });
      this.load();
    });
  },
  quickPackages(e) {
    const id = e.currentTarget.dataset.id;
    wx.navigateTo({ url: '/pages/admin/student-packages/index?id=' + id });
  },
  quickDelete(e) {
    const id = e.currentTarget.dataset.id;
    const name = e.currentTarget.dataset.name || id;
    wx.showModal({
      title: '确认删除学生',
      content: '确定软删除「' + name + '」？删除后可在数据管理恢复。',
      success: (m) => {
        if (!m.confirm) return;
        callCloud('studentService', { action: 'softDeleteStudent', studentId: id }).then((res) => {
          if (!res || !res.ok) { wx.showToast({ title: (res && res.error) || '删除失败', icon: 'none' }); return; }
          wx.showToast({ title: '已删除', icon: 'none' });
          this.load();
        });
      }
    });
  },
  regretDelete() {
    const stu = this.data.selected;
    if (!stu) return;
    wx.showModal({
      title: '确认删除学生',
      content: '确定软删除「' + (stu.name || stu.studentId) + '」？',
      success: (m) => {
        if (!m.confirm) return;
        callCloud('studentService', { action: 'softDeleteStudent', studentId: stu.studentId }).then((res) => {
          if (!res || !res.ok) { wx.showToast({ title: (res && res.error) || '删除失败', icon: 'none' }); return; }
          wx.showToast({ title: '已删除', icon: 'none' });
          this.closeModal(); this.load();
        });
      }
    });
  },
  goLevel3(e) {
    const map = {
      'student-profile': '/pages/admin/student-profile/index',
      'student-packages': '/pages/admin/student-packages/index',
      'student-bookings': '/pages/admin/student-bookings/index'
    };
    const target = map[e.currentTarget.dataset.page];
    if (target && this.data.selected) wx.navigateTo({ url: target + '?id=' + this.data.selected.studentId });
  }
});
