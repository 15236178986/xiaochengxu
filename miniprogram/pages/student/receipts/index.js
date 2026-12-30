'use strict';
const { callCloud } = require('../../../utils/request');
const { statusLabel } = require('../../../utils/labels');

Page({
  data: { list: [], pendingCount: 0, complaints: [], complaintModal: null, issueDescription: '' },
  onShow() { this.loadData(); },
  goTeachers() { wx.redirectTo({ url: '/pages/student/teachers/index' }); },
  goCourses() { wx.redirectTo({ url: '/pages/student/bookings/index' }); },
  goReplays() { wx.redirectTo({ url: '/pages/student/replays/index' }); },
  loadData() {
    callCloud('bookingService', { action: 'listBookings' }).then((res) => {
      if (res && res.ok) {
        const list = (res.data || []).filter((b) => b.status === 'receipt_sent' || b.receiptId);
        const pendingCount = list.filter((b) => b.status === 'receipt_sent').length;
        this.setData({ list, pendingCount });
      }
    });
    callCloud('complaintService', { action: 'listComplaints' }).then((res) => {
      if (res && res.ok) this.setData({ complaints: (res.data || []).map((c) => Object.assign({}, c, { statusLabel: c.statusLabel || statusLabel(c.status), teacherName: c.teacherName || '任课老师', subject: c.subject || '课堂回执' })) });
    });
  },
  confirmNormal(e) {
    const item = e.currentTarget.dataset.item;
    callCloud('bookingService', {
      action: 'confirmReceiptChoice',
      choice: 'normal',
      bookingId: item.bookingId,
      receiptId: item.receiptId || '',
      teacherId: item.teacherId
    }).then((res) => {
      wx.showToast({ title: res && res.ok ? '已完成正常回执' : (res.error || '操作失败'), icon: 'none' });
      if (res && res.ok) this.loadData();
    });
  },
  openComplaint(e) {
    this.setData({ complaintModal: e.currentTarget.dataset.item, issueDescription: '' });
  },
  closeComplaint() { this.setData({ complaintModal: null }); },
  noop() {},
  onCmpInput(e) { this.setData({ issueDescription: e.detail.value }); },
  submitComplaint() {
    const item = this.data.complaintModal;
    callCloud('bookingService', {
      action: 'confirmReceiptChoice',
      choice: 'complaint',
      bookingId: item.bookingId,
      receiptId: item.receiptId || '',
      teacherId: item.teacherId,
      issueDescription: this.data.issueDescription
    }).then((res) => {
      wx.showToast({ title: res && res.ok ? '已提交投诉建议' : (res.error || '请填写具体问题'), icon: 'none' });
      if (res && res.ok) {
        this.setData({ complaintModal: null });
        this.loadData();
      }
    });
  },
  withdrawCmp(e) {
    callCloud('complaintService', { action: 'withdrawComplaint', complaintId: e.currentTarget.dataset.id }).then((res) => {
      wx.showToast({ title: res && res.ok ? '已撤回' : (res.error || '撤回失败'), icon: 'none' });
      if (res && res.ok) this.loadData();
    });
  }
});
