'use strict';
const { callCloud } = require('../../../utils/request');
Page({
  data: {
    studentId: '', packages: [], appendInputs: {},
    teachers: [], teacherNames: [], selectedTeacherIdx: 0,
    newPkg: { teacherId: '', subject: '数学', initialLessons: '10' }
  },
  onLoad(opts) {
    const app = getApp();
    const mode = (app && app.globalData && app.globalData.dataMode) || 'demo';
    const id = (opts && opts.id) || (mode === 'demo' ? 'stu_demo_001' : '');
    this.setData({ studentId: id });
  },
  onShow() {
    if (!this.data.studentId) {
      wx.showToast({ title: '缺少学生编号，请从列表进入', icon: 'none' });
      return;
    }
    this.loadTeachers();
    this.load();
  },
  loadTeachers() {
    callCloud('teacherService', { action: 'listTeachers', tab: 'normal' }).then((res) => {
      if (!res || !res.ok) return;
      const teachers = res.data || [];
      const teacherNames = teachers.map((t) => (t.name || t.teacherId) + (t.subjects && t.subjects.length ? ' · ' + t.subjects.join('/') : ''));
      const curIdx = Math.max(0, teachers.findIndex((t) => t.teacherId === this.data.newPkg.teacherId));
      this.setData({
        teachers,
        teacherNames,
        selectedTeacherIdx: curIdx,
        'newPkg.teacherId': teachers[curIdx] ? teachers[curIdx].teacherId : ''
      });
    });
  },
  onTeacherPick(e) {
    const idx = Number(e.detail.value || 0);
    const t = this.data.teachers[idx];
    this.setData({
      selectedTeacherIdx: idx,
      'newPkg.teacherId': t ? t.teacherId : ''
    });
  },
  load() {
    callCloud('studentService', { action: 'getStudentDetail', studentId: this.data.studentId }).then((res) => {
      if (!res || !res.ok || !res.data) {
        wx.showToast({ title: (res && res.error) || '加载失败', icon: 'none' });
        return;
      }
      this.setData({ packages: res.data.packages || [] });
    });
  },
  onNewInput(e) {
    const key = e.currentTarget.dataset.key;
    this.setData({ ['newPkg.' + key]: e.detail.value });
  },
  onAppendInput(e) {
    const id = e.currentTarget.dataset.id;
    this.setData({ ['appendInputs.' + id]: e.detail.value });
  },
  createPkg() {
    const p = this.data.newPkg;
    if (!p.teacherId) { wx.showToast({ title: '请先选择老师', icon: 'none' }); return; }
    callCloud('studentService', {
      action: 'createLessonPackage',
      studentId: this.data.studentId,
      teacherId: p.teacherId,
      subject: p.subject,
      initialLessons: Number(p.initialLessons || 10)
    }).then((res) => {
      if (!res || !res.ok) { wx.showToast({ title: (res && res.error) || '建包失败', icon: 'none' }); return; }
      wx.showToast({ title: '建包成功', icon: 'success' }); this.load();
    });
  },
  topUpCustom(e) {
    const id = e.currentTarget.dataset.id;
    const n = Number(this.data.appendInputs[id] || 0);
    if (!(n > 0)) { wx.showToast({ title: '请输入正整数课时', icon: 'none' }); return; }
    callCloud('studentService', { action: 'topUpPackage', packageId: id, deltaLessons: n, note: '管理员追加' }).then((res) => {
      if (!res || !res.ok) { wx.showToast({ title: (res && res.error) || '追加失败', icon: 'none' }); return; }
      this.setData({ ['appendInputs.' + id]: '' });
      wx.showToast({ title: '已追加 ' + n + ' 节', icon: 'success' }); this.load();
    });
  },
  topUpQuick(e) {
    callCloud('studentService', { action: 'topUpPackage', packageId: e.currentTarget.dataset.id, deltaLessons: 2, note: '快捷追加' }).then((res) => {
      if (!res || !res.ok) { wx.showToast({ title: (res && res.error) || '追加失败', icon: 'none' }); return; }
      wx.showToast({ title: '已追加 +2 节', icon: 'success' }); this.load();
    });
  },
  undoAppend(e) {
    const ds = e.currentTarget.dataset;
    callCloud('studentService', { action: 'undoAppendRecord', packageId: ds.pkg, recordId: ds.rec }).then((res) => {
      if (!res || !res.ok) { wx.showToast({ title: (res && res.error) || '撤销失败', icon: 'none' }); return; }
      wx.showToast({ title: '已撤销该条追加', icon: 'none' }); this.load();
    });
  },
  deletePkg(e) {
    const id = e.currentTarget.dataset.id;
    wx.showModal({
      title: '确认删除课程包',
      content: '确定软删除该课程包？',
      success: (m) => {
        if (!m.confirm) return;
        callCloud('studentService', { action: 'deletePackage', packageId: id }).then((res) => {
          if (!res || !res.ok) { wx.showToast({ title: (res && res.error) || '删除失败', icon: 'none' }); return; }
          wx.showToast({ title: '已删除课程包', icon: 'none' }); this.load();
        });
      }
    });
  }
});
