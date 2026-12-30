'use strict';
const { callCloud } = require('../../../utils/request');

Page({
  data: {
    studentId: '',
    packages: [],
    newPkg: { teacherId: '', subject: '', initialLessons: '' }
  },
  onLoad(query) {
    this.setData({ studentId: query.studentId || query.id || '' });
  },
  onShow() { if (this.data.studentId) this.loadData(); },
  loadData() {
    callCloud('studentService', { action: 'getStudentDetail', studentId: this.data.studentId }).then((res) => {
      if (res && res.ok && res.data) {
        this.setData({ packages: res.data.packages || [] });
      }
    });
  },
  onNewInput(e) {
    const key = e.currentTarget.dataset.key;
    this.setData({ [`newPkg.${key}`]: e.detail.value });
  },
  createPkg() {
    const { teacherId, subject, initialLessons } = this.data.newPkg;
    callCloud('studentService', {
      action: 'createLessonPackage',
      studentId: this.data.studentId,
      teacherId,
      subject,
      initialLessons: Number(initialLessons || 0)
    }).then((res) => {
      wx.showToast({ title: res && res.ok ? '已创建课程包' : (res.error || '创建失败'), icon: 'none' });
      if (res && res.ok) this.loadData();
    });
  },
  topUpQuick(e) {
    callCloud('studentService', {
      action: 'topUpPackage',
      packageId: e.currentTarget.dataset.id,
      deltaLessons: 2,
      note: '管理端追加课时'
    }).then((res) => {
      wx.showToast({ title: res && res.ok ? '已追加 2 节' : (res.error || '操作失败'), icon: 'none' });
      if (res && res.ok) this.loadData();
    });
  },
  undoAppend(e) {
    callCloud('studentService', {
      action: 'undoAppendRecord',
      packageId: e.currentTarget.dataset.pkg,
      recordId: e.currentTarget.dataset.rec
    }).then((res) => {
      wx.showToast({ title: res && res.ok ? '已撤销追加' : (res.error || '撤销失败'), icon: 'none' });
      if (res && res.ok) this.loadData();
    });
  },
  deletePkg(e) {
    callCloud('studentService', { action: 'deletePackage', packageId: e.currentTarget.dataset.id }).then((res) => {
      wx.showToast({ title: res && res.ok ? '已删除课程包' : (res.error || '删除失败'), icon: 'none' });
      if (res && res.ok) this.loadData();
    });
  }
});
