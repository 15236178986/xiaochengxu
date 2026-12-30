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
  resolveTeacherId() {
    const app = getApp();
    const gd = (app && app.globalData) || {};
    const tid = gd.teacherId || (gd.userRole === 'teacher' ? gd.userId : '') || gd.userId || '';
    if (tid) return tid;
    return gd.dataMode === 'demo' ? 'tch_demo_001' : '';
  },
  load() {
    const tid = this.resolveTeacherId();
    if (!tid) {
      wx.showToast({ title: '未获取到老师身份，请先激活账号', icon: 'none' });
      return;
    }
    callCloud('teacherService', { action: 'getTeacherDetail', teacherId: tid }).then((res) => {
      if (!res || !res.ok || !res.data) {
        wx.showToast({ title: (res && res.error) || '加载失败', icon: 'none' });
        return;
      }
      const p = res.data.teacher || res.data;
      this.setData({ profile: p });
    });
  },
  enterEdit() {
    const p = this.data.profile || {};
    this.setData({
      editing: true,
      draft: {
        avatarUrl: p.avatarUrl || p.avatar || '',
        portraitUrl: p.portraitUrl || '',
        education: p.education || '',
        experienceSummary: p.experienceSummary || '',
        teachingStyle: p.teachingStyle || '',
        availableSlots: p.availableSlots || ''
      },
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
  uploadImage(field, label) {
    const app = getApp();
    const mode = (app && app.globalData && app.globalData.dataMode) || 'demo';
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      success: (res) => {
        const tempFilePath = res && res.tempFiles && res.tempFiles[0] && res.tempFiles[0].tempFilePath;
        if (!tempFilePath) { wx.showToast({ title: '未获取到图片路径', icon: 'none' }); return; }
        if (mode === 'real' && wx.cloud && wx.cloud.uploadFile) {
          const ext = tempFilePath.split('.').pop() || 'png';
          const cloudPath = 'teachers/' + (this.data.profile.teacherId || 'tch') + '/' + field + '_' + Date.now() + '.' + ext;
          wx.showLoading({ title: '上传中...' });
          wx.cloud.uploadFile({
            cloudPath,
            filePath: tempFilePath,
            success: (up) => {
              wx.hideLoading();
              this.setData({ ['draft.' + field]: up.fileID });
              wx.showToast({ title: label + '已上传', icon: 'success' });
            },
            fail: () => {
              wx.hideLoading();
              wx.showToast({ title: label + '上传失败', icon: 'none' });
            }
          });
        } else {
          this.setData({ ['draft.' + field]: tempFilePath });
          wx.showToast({ title: label + '已选择', icon: 'success' });
        }
      }
    });
  },
  pickAvatar() { this.uploadImage('avatarUrl', '头像'); },
  pickPortrait() { this.uploadImage('portraitUrl', '形象照'); },
  saveProfile() {
    const tid = (this.data.profile && this.data.profile.teacherId) || this.resolveTeacherId();
    if (!tid) { wx.showToast({ title: '缺少老师编号，无法保存', icon: 'none' }); return; }
    const profile = Object.assign({}, this.data.draft, {
      highlights: this.data.draftHighlights,
      cases: this.data.draftCases,
      videos: this.data.draftVideos
    });
    callCloud('teacherService', { action: 'updateTeacherProfile', teacherId: tid, profile }).then((res) => {
      if (!res || !res.ok) { wx.showToast({ title: (res && res.error) || '保存失败', icon: 'none' }); return; }
      wx.showToast({ title: '资料已保存', icon: 'success' });
      this.setData({ editing: false }); this.load();
    });
  }
});
