'use strict';
const { callCloud } = require('../../../utils/request');
Page({
  data: { tab: 'normal', keyword: '', list: [], selected: null, giftInput: '0' },
  onLoad(opts) { if (opts && opts.tab) this.setData({ tab: opts.tab }); },
  onShow() { this.load(); },
  switchTab(e) { this.setData({ tab: e.currentTarget.dataset.tab }, () => this.load()); },
  onSearch(e) { this.setData({ keyword: e.detail.value || '' }, () => this.load()); },
  load() {
    callCloud('teacherService', { action: 'listTeachers', tab: this.data.tab, keyword: this.data.keyword }).then((res) => {
      if (res && res.ok) this.setData({ list: res.data || [] });
    });
  },
  openDrawer(e) {
    const item = e.currentTarget.dataset.item;
    this.setData({ selected: item, giftInput: String(item.giftQuota || 0) });
  },
  closeDrawer() { this.setData({ selected: null }); },
  noop() {},
  setLevel(e) {
    const level = e.currentTarget.dataset.level;
    callCloud('teacherService', { action: 'updateTeacherLevel', teacherId: this.data.selected.teacherId, level }).then((res) => {
      if (!res || !res.ok) { wx.showToast({ title: (res && res.error) || '操作失败', icon: 'none' }); return; }
      this.setData({ 'selected.level': level }); wx.showToast({ title: '已设为 ' + level + ' 级', icon: 'success' }); this.load();
    });
  },
  onGiftInput(e) { this.setData({ giftInput: e.detail.value }); },
  saveGift() {
    callCloud('teacherService', { action: 'setGiftQuota', teacherId: this.data.selected.teacherId, giftQuota: Number(this.data.giftInput || 0) }).then((res) => {
      if (!res || !res.ok) { wx.showToast({ title: (res && res.error) || '操作失败', icon: 'none' }); return; }
      wx.showToast({ title: '额度已更新', icon: 'success' }); this.load();
    });
  },
  approveTeacher() {
    callCloud('teacherService', { action: 'updateTeacherStatus', teacherId: this.data.selected.teacherId, status: 'published', listed: true }).then((res) => {
      if (!res || !res.ok) { wx.showToast({ title: (res && res.error) || '操作失败', icon: 'none' }); return; }
      wx.showToast({ title: '审核已通过', icon: 'success' }); this.closeDrawer(); this.load();
    });
  },
  rejectTeacher() {
    callCloud('teacherService', { action: 'updateTeacherStatus', teacherId: this.data.selected.teacherId, status: 'rejected', listed: false }).then((res) => {
      if (!res || !res.ok) { wx.showToast({ title: (res && res.error) || '操作失败', icon: 'none' }); return; }
      wx.showToast({ title: '已驳回申请', icon: 'none' }); this.closeDrawer(); this.load();
    });
  },
  toggleListed() {
    const next = !this.data.selected.listed;
    callCloud('teacherService', { action: 'updateTeacherStatus', teacherId: this.data.selected.teacherId, listed: next }).then((res) => {
      if (!res || !res.ok) { wx.showToast({ title: (res && res.error) || '操作失败', icon: 'none' }); return; }
      this.setData({ 'selected.listed': next }); wx.showToast({ title: next ? '已上架' : '已下架', icon: 'none' }); this.load();
    });
  },
  deleteTeacher() {
    const tid = this.data.selected && this.data.selected.teacherId;
    wx.showModal({
      title: '确认删除老师',
      content: '确定软删除该老师档案？删除后可从数据管理恢复。',
      success: (m) => {
        if (!m.confirm) return;
        callCloud('teacherService', { action: 'softDeleteTeacher', teacherId: tid }).then((res) => {
          if (!res || !res.ok) { wx.showToast({ title: (res && res.error) || '操作失败', icon: 'none' }); return; }
          wx.showToast({ title: '已删除', icon: 'none' }); this.closeDrawer(); this.load();
        });
      }
    });
  },
  openCourses(e) { wx.navigateTo({ url: '/pages/admin/teacher-courses/index?id=' + e.currentTarget.dataset.id }); },
  openProfile(e) { wx.navigateTo({ url: '/pages/admin/teacher-profile/index?id=' + e.currentTarget.dataset.id }); },
  openReceipts(e) { wx.navigateTo({ url: '/pages/admin/teacher-receipts/index?id=' + e.currentTarget.dataset.id }); }
});
