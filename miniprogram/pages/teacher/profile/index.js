'use strict';
const { callCloud } = require('../../../utils/request');
const h = require('../../../utils/helpers');

Page({
  data: {
    editing: false,
    profile: { videos: [], cases: [], highlights: [] },
    draft: {},
    draftVideoUrl: ''
  },
  onShow() { this.loadProfile(); },
  goWorkspace() { wx.redirectTo({ url: '/pages/teacher/workspace/index' }); },
  goStudents() { wx.redirectTo({ url: '/pages/teacher/packages/index' }); },
  loadProfile() {
    callCloud('teacherService', { action: 'listTeachers', tab: 'normal' }).then((res) => {
      if (res && res.ok && res.data && res.data.length > 0) {
        const p = res.data[0];
        this.setData({ profile: p });
      }
    });
  },
  enterEdit() {
    const p = this.data.profile;
    this.setData({
      editing: true,
      draft: Object.assign({}, p),
      draftVideoUrl: p.videos && p.videos[0] ? p.videos[0].url : ''
    });
  },
  cancelEdit() { this.setData({ editing: false }); },
  onDraftInput(e) {
    this.setData({ [`draft.${e.currentTarget.dataset.key}`]: e.detail.value });
  },
  onVideoUrlInput(e) { this.setData({ draftVideoUrl: e.detail.value }); },
  pickAvatar() {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      success: (res) => {
        const path = res.tempFiles[0].tempFilePath;
        this.setData({ 'draft.avatar': path });
        wx.showToast({ title: '已选择头像', icon: 'none' });
      }
    });
  },
  pickPortrait() {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      success: (res) => {
        const path = res.tempFiles[0].tempFilePath;
        this.setData({ 'draft.portrait': path });
        wx.showToast({ title: '已选择形象照', icon: 'none' });
      }
    });
  },
  saveProfile() {
    const url = String(this.data.draftVideoUrl || '').trim();
    if (url && !h.isValidHttpsUrl(url)) {
      wx.showToast({ title: '视频链接需以 https:// 开头', icon: 'none' });
      return;
    }
    const payload = Object.assign({}, this.data.draft, {
      videos: url ? [{ id: 'vid_1', title: '试讲视频', url }] : []
    });
    callCloud('teacherService', { action: 'updateTeacherProfile', teacherId: this.data.profile.teacherId, profile: payload }).then((res) => {
      if (res && res.ok) {
        this.setData({ profile: res.data || payload, editing: false });
        wx.showToast({ title: '资料已保存', icon: 'success' });
      } else {
        wx.showToast({ title: res.error || '保存失败', icon: 'none' });
      }
    });
  }
});
