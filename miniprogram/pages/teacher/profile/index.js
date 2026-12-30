'use strict';
const { callCloud } = require('../../../utils/request');
Page({
  data: {
    editing: false, profile: {}, draft: {},
    draftHighlights: [], newHighlight: '',
    draftCases: [], newCaseTag: '', newCaseOutcome: '',
    draftVideos: [], newVideoTitle: '', newVideoUrl: ''
  },
  onShow() { this.load(); },
  load() {
    const app = getApp();
    const tid = (app && app.globalData && app.globalData.userId) || 'tch_demo_001';
    callCloud('teacherService', { action: 'getTeacherDetail', teacherId: tid }).then((res) => {
      if (res && res.ok && res.data) {
        const p = res.data.teacher || res.data;
        this.setData({ profile: p });
      }
    });
  },
  enterEdit() {
    const p = this.data.profile || {};
    this.setData({
      editing: true,
      draft: { education: p.education || '', experienceSummary: p.experienceSummary || '', teachingStyle: p.teachingStyle || '', availableSlots: p.availableSlots || '' },
      draftHighlights: (p.highlights || []).slice(),
      draftCases: (p.cases || []).map((c) => Object.assign({}, c)),
      draftVideos: (p.videos || []).slice(),
      newHighlight: '', newCaseTag: '', newCaseOutcome: '', newVideoTitle: '', newVideoUrl: ''
    });
  },
  cancelEdit() { this.setData({ editing: false }); },
  onDraftInput(e) { this.setData({ ['draft.' + e.currentTarget.dataset.key]: e.detail.value }); },
  onHighlightInput(e) { this.setData({ newHighlight: e.detail.value }); },
  addHighlight() {
    const v = (this.data.newHighlight || '').trim();
    if (!v) return;
    this.setData({ draftHighlights: this.data.draftHighlights.concat(v), newHighlight: '' });
  },
  removeHighlight(e) {
    const list = this.data.draftHighlights.slice();
    list.splice(Number(e.currentTarget.dataset.idx), 1);
    this.setData({ draftHighlights: list });
  },
  onCaseTagInput(e) { this.setData({ newCaseTag: e.detail.value }); },
  onCaseOutcomeInput(e) { this.setData({ newCaseOutcome: e.detail.value }); },
  addCase() {
    const studentTag = (this.data.newCaseTag || '').trim();
    const outcome = (this.data.newCaseOutcome || '').trim();
    if (!studentTag || !outcome) { wx.showToast({ title: '请填写标签与成果', icon: 'none' }); return; }
    this.setData({ draftCases: this.data.draftCases.concat({ studentTag, outcome }), newCaseTag: '', newCaseOutcome: '' });
  },
  removeCase(e) {
    const list = this.data.draftCases.slice();
    list.splice(Number(e.currentTarget.dataset.idx), 1);
    this.setData({ draftCases: list });
  },
  onVideoTitleInput(e) { this.setData({ newVideoTitle: e.detail.value }); },
  onVideoUrlInput(e) { this.setData({ newVideoUrl: e.detail.value }); },
  addVideo() {
    const url = (this.data.newVideoUrl || '').trim();
    if (!url.startsWith('https://')) { wx.showToast({ title: '需以 https:// 开头', icon: 'none' }); return; }
    const title = (this.data.newVideoTitle || '试讲视频').trim();
    this.setData({ draftVideos: this.data.draftVideos.concat({ id: 'vid_' + Date.now(), title, url }), newVideoTitle: '', newVideoUrl: '' });
  },
  removeVideo(e) {
    const list = this.data.draftVideos.slice();
    list.splice(Number(e.currentTarget.dataset.idx), 1);
    this.setData({ draftVideos: list });
  },
  pickAvatar() { wx.chooseMedia({ count: 1, mediaType: ['image'], success: () => wx.showToast({ title: '头像已选择', icon: 'success' }) }); },
  pickPortrait() { wx.chooseMedia({ count: 1, mediaType: ['image'], success: () => wx.showToast({ title: '形象照已选择', icon: 'success' }) }); },
  saveProfile() {
    const profile = Object.assign({}, this.data.draft, {
      highlights: this.data.draftHighlights,
      cases: this.data.draftCases,
      videos: this.data.draftVideos
    });
    callCloud('teacherService', { action: 'updateTeacherProfile', teacherId: this.data.profile.teacherId || 'tch_demo_001', profile }).then(() => {
      wx.showToast({ title: '资料已保存', icon: 'success' });
      this.setData({ editing: false }); this.load();
    });
  }
});
