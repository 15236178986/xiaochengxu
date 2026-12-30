'use strict';
const { callCloud } = require('../../../utils/request');
Page({
  data: { tab: 'normal', list: [], selected: null, giftInput: '0' },
  onLoad(opts) { if (opts && opts.tab) this.setData({ tab: opts.tab }); },
  onShow() { this.load(); },
  switchTab(e) { this.setData({ tab: e.currentTarget.dataset.tab }, () => this.load()); },
  load() {
    callCloud('teacherService', { action: 'listTeachers', tab: this.data.tab }).then((res) => {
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
    callCloud('teacherService', { action: 'updateTeacherLevel', teacherId: this.data.selected.teacherId, level }).then(() => {
      this.setData({ 'selected.level': level }); wx.showToast({ title: '已设为 ' + level + ' 级', icon: 'success' }); this.load();
    });
  },
  onGiftInput(e) { this.setData({ giftInput: e.detail.value }); },
  saveGift() {
    callCloud('teacherService', { action: 'setGiftQuota', teacherId: this.data.selected.teacherId, giftQuota: Number(this.data.giftInput || 0) }).then(() => {
      wx.showToast({ title: '额度已更新', icon: 'success' }); this.load();
    });
  },
  approveTeacher() {
    callCloud('teacherService', { action: 'updateTeacherStatus', teacherId: this.data.selected.teacherId, status: 'published', listed: true }).then(() => {
      wx.showToast({ title: '审核已通过', icon: 'success' }); this.closeDrawer(); this.load();
    });
  },
  toggleListed() {
    const next = !this.data.selected.listed;
    callCloud('teacherService', { action: 'updateTeacherStatus', teacherId: this.data.selected.teacherId, listed: next }).then(() => {
      this.setData({ 'selected.listed': next }); wx.showToast({ title: next ? '已上架' : '已下架', icon: 'none' }); this.load();
    });
  },
  deleteTeacher() {
    callCloud('teacherService', { action: 'softDeleteTeacher', teacherId: this.data.selected.teacherId }).then(() => {
      wx.showToast({ title: '已删除', icon: 'none' }); this.closeDrawer(); this.load();
    });
  },
  openCourses(e) { wx.navigateTo({ url: '/pages/admin/teacher-courses/index?id=' + e.currentTarget.dataset.id }); },
  openProfile(e) { wx.navigateTo({ url: '/pages/admin/teacher-profile/index?id=' + e.currentTarget.dataset.id }); },
  openReceipts(e) { wx.navigateTo({ url: '/pages/admin/teacher-receipts/index?id=' + e.currentTarget.dataset.id }); }
});
