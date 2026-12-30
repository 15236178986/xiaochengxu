'use strict';
const { callCloud } = require('../../../utils/request');

Page({
  data: {
    teacherId: '', teacher: null,
    showTrialModal: false,
    subjects: ['学科辅导'], subjectIdx: 0,
    preferredDate: '', preferredTime: '', note: ''
  },
  onLoad(query) {
    this.setData({ teacherId: query.teacherId || query.id || '' });
  },
  onShow() { if (this.data.teacherId) this.loadDetail(); },
  loadDetail() {
    callCloud('teacherService', { action: 'getTeacherDetail', teacherId: this.data.teacherId }).then((res) => {
      if (res && res.ok && res.data && res.data.teacher) {
        const t = res.data.teacher;
        const subjects = Array.isArray(t.subjects) && t.subjects.length ? t.subjects : ['学科辅导'];
        this.setData({ teacher: t, subjects, subjectIdx: 0, preferredTime: t.availableSlots || '' });
      }
    });
  },
  requestTrial() { this.setData({ showTrialModal: true }); },
  closeTrialModal() { this.setData({ showTrialModal: false }); },
  noop() {},
  onSubjectPick(e) { this.setData({ subjectIdx: Number(e.detail.value || 0) }); },
  onDatePick(e) { this.setData({ preferredDate: e.detail.value }); },
  onTimeInput(e) { this.setData({ preferredTime: e.detail.value || '' }); },
  onNoteInput(e) { this.setData({ note: e.detail.value || '' }); },
  submitTrial() {
    const t = this.data.teacher;
    if (!t) return;
    const subject = this.data.subjects[this.data.subjectIdx] || '学科辅导';
    const slot = ((this.data.preferredDate ? this.data.preferredDate + ' ' : '') + (this.data.preferredTime || '')).trim() || (t.availableSlots || '近期晚上');
    callCloud('bookingService', {
      action: 'requestBooking',
      teacherId: t.teacherId,
      subject,
      type: 'trial',
      preferredTime: slot,
      note: (this.data.note || '').trim()
    }).then((res) => {
      if (!res || !res.ok) { wx.showToast({ title: (res && res.error) || '申请失败', icon: 'none' }); return; }
      wx.showToast({ title: '已发送试课申请', icon: 'success' });
      this.setData({ showTrialModal: false, note: '' });
    });
  }
});
