'use strict';
const { callCloud } = require('../../../utils/request');
Page({
  data: {
    students: [], requests: [],
    declineModal: null, declineReason: '',
    compModal: null, compHours: '1', compReason: ''
  },
  onShow() { this.load(); },
  load() {
    callCloud('studentService', { action: 'listStudents' }).then((res) => {
      if (res && res.ok) this.setData({ students: res.data || [] });
    });
    callCloud('bookingService', { action: 'listBookings' }).then((res) => {
      if (!res || !res.ok) return;
      const list = (res.data || []).filter(b => b.status === 'pending_teacher');
      this.setData({ requests: list });
    });
  },
  acceptReq(e) {
    callCloud('bookingService', { action: 'respondBookingRequest', bookingId: e.currentTarget.dataset.id, accept: true, decision: 'accept' }).then((res) => {
      if (!res || !res.ok) { wx.showToast({ title: (res && res.error) || '操作失败', icon: 'none' }); return; }
      wx.showToast({ title: '已接受申请', icon: 'success' }); this.load();
    });
  },
  declineReq(e) {
    this.setData({ declineModal: e.currentTarget.dataset.id, declineReason: '' });
  },
  closeDecline() { this.setData({ declineModal: null, declineReason: '' }); },
  onDeclineInput(e) { this.setData({ declineReason: e.detail.value || '' }); },
  confirmDecline() {
    const reason = (this.data.declineReason || '').trim();
    if (!reason) { wx.showToast({ title: '请填写婉拒原因', icon: 'none' }); return; }
    callCloud('bookingService', { action: 'respondBookingRequest', bookingId: this.data.declineModal, accept: false, decision: 'decline', reason }).then((res) => {
      if (!res || !res.ok) { wx.showToast({ title: (res && res.error) || '操作失败', icon: 'none' }); return; }
      wx.showToast({ title: '已婉拒', icon: 'none' }); this.closeDecline(); this.load();
    });
  },
  toggleConverted(e) {
    const { id, conv } = e.currentTarget.dataset;
    callCloud('teacherService', { action: 'toggleConversionStatus', studentId: id, converted: !conv }).then((res) => {
      if (!res || !res.ok) { wx.showToast({ title: (res && res.error) || '操作失败', icon: 'none' }); return; }
      wx.showToast({ title: !conv ? '已标记为正式学员' : '已撤销转化', icon: 'success' }); this.load();
    });
  },
  applyComp(e) {
    const { id, name } = e.currentTarget.dataset;
    this.setData({ compModal: { studentId: id, studentName: name }, compHours: '1', compReason: '' });
  },
  closeComp() { this.setData({ compModal: null, compHours: '1', compReason: '' }); },
  onCompHours(e) { this.setData({ compHours: e.detail.value }); },
  onCompReason(e) { this.setData({ compReason: e.detail.value }); },
  submitComp() {
    const hours = Number(this.data.compHours || 0);
    const reason = (this.data.compReason || '').trim();
    if (!(hours > 0)) { wx.showToast({ title: '补课课时须大于 0', icon: 'none' }); return; }
    if (!reason) { wx.showToast({ title: '请填写补课原因', icon: 'none' }); return; }
    const m = this.data.compModal;
    callCloud('teacherService', { action: 'submitCompensationRequest', studentId: m.studentId, studentName: m.studentName, hours, reason }).then((res) => {
      if (!res || !res.ok) { wx.showToast({ title: (res && res.error) || '提交失败', icon: 'none' }); return; }
      wx.showToast({ title: '补课申请已提交', icon: 'success' }); this.closeComp();
    });
  },
  noop() {}
});
