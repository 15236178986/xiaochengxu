const { callCloud } = require('../../../utils/request');
Page({
  data: { bookings: [], complaintForm: null },
  onShow() {
    callCloud('bookingService', { action: 'listBookings' }).then((res) => {
      if (res && res.ok) this.setData({ bookings: res.data || [] });
    });
  },
  confirm(e) {
    callCloud('bookingService', { action: 'confirmConsumption', bookingId: e.currentTarget.dataset.id }).then(() => this.onShow());
  },
  openComplaint(e) {
    const b = e.currentTarget.dataset.item;
    this.setData({ complaintForm: { bookingId: b.bookingId, teacherId: b.teacherId, issueDescription: '' } });
  },
  closeComplaint() { this.setData({ complaintForm: null }); },
  noop() {},
  onComplaintInput(e) { this.setData({ 'complaintForm.issueDescription': e.detail.value }); },
  submitComplaint() {
    callCloud('complaintService', { action: 'submitComplaint', ...this.data.complaintForm }).then((res) => {
      wx.showToast({ title: res.ok ? '投诉已提交，教务将跟进处理' : res.error, icon: 'none' });
      if (res.ok) this.closeComplaint();
    });
  }
});