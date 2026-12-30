'use strict';
const { callCloud } = require('../../../utils/request');

Page({
  data: { list: [], filtered: [], keyword: '', subjectFilter: 'all', gradeFilter: 'all', trialUnlocked: true },
  onShow() { this.loadList(); this.checkQuota(); },
  checkQuota() {
    const app = getApp();
    const gd = (app && app.globalData) || {};
    const studentId = gd.studentId || (gd.userRole === 'student' ? gd.userId : '') || (gd.dataMode === 'demo' ? 'stu_demo_001' : '');
    if (!studentId) return;
    callCloud('studentService', { action: 'getStudentDetail', studentId }).then((res) => {
      if (res && res.ok && res.data && res.data.student) {
        const stu = res.data.student;
        const rem = Number(stu.trialQuotaRemaining !== undefined ? stu.trialQuotaRemaining : 6) + Number(stu.compensationTrialRemaining || 0);
        this.setData({ trialUnlocked: rem > 0 });
      }
    });
  },
  loadList() {
    callCloud('teacherService', { action: 'listTeachers', keyword: this.data.keyword }).then((res) => {
      if (res && res.ok) this.setData({ list: res.data || [] }, () => this.applyFilter());
    });
  },
  onSearch(e) { this.setData({ keyword: e.detail.value || '' }, () => this.loadList()); },
  onSubjectFilter(e) { this.setData({ subjectFilter: e.currentTarget.dataset.val }, () => this.applyFilter()); },
  onGradeFilter(e) { this.setData({ gradeFilter: e.currentTarget.dataset.val }, () => this.applyFilter()); },
  applyFilter() {
    const sf = this.data.subjectFilter;
    const gf = this.data.gradeFilter;
    const filtered = this.data.list.filter((t) => {
      if (sf !== 'all' && !(Array.isArray(t.subjects) && t.subjects.includes(sf))) return false;
      if (gf !== 'all' && !String(t.grades || '').includes(gf)) return false;
      return true;
    });
    this.setData({ filtered });
  },
  openTeacher(e) {
    wx.navigateTo({ url: '/pages/student/teacher-detail/index?teacherId=' + e.currentTarget.dataset.id });
  },
  goCourses() { wx.redirectTo({ url: '/pages/student/bookings/index' }); },
  goReplays() { wx.redirectTo({ url: '/pages/student/replays/index' }); },
  goReceipts() { wx.redirectTo({ url: '/pages/student/receipts/index' }); }
});
