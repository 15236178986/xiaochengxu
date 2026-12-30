'use strict';
const { callCloud } = require('../../../utils/request');
Page({
  data: {
    editing: false, profile: {}, draft: {},
    draftHighlights: [], newHighlight: '',
    draftVideos: [], newVideoTitle: '', newVideoUrl: ''
  },
  onShow() { this.load(); },
  load() {
    callCloud('teacherService', { action: 'getTeacherDetail', teacherId: 'tch_demo_001' }).then((res) => {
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
      draftVideos: (p.videos || []).slice(),
      newHighlight: '', newVideoTitle: '', newVideoUrl: ''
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
      videos: this.data.draftVideos
    });
    callCloud('teacherService', { action: 'updateTeacherProfile', teacherId: this.data.profile.teacherId || 'tch_demo_001', profile }).then(() => {
      wx.showToast({ title: '资料已保存', icon: 'success' });
      this.setData({ editing: false }); this.load();
    });
  }
});
