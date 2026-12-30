const { callCloud } = require('../../../utils/request');
const { statusLabel } = require('../../../utils/labels');
Page({
  data: { studentId: '', bookings: [], complaints: [], resolveModal: null, replyInput: '' },
  onLoad(q) { this.setData({ studentId: (q && q.id) || '' }); },
  onShow() { if (this.data.studentId) this.load(); },
  load() {
    callCloud('studentService', { action: 'getStudentDetail', studentId: this.data.studentId }).then((res) => {
      if (!res || !res.ok || !res.data) return;
      this.setData({
        bookings: (res.data.bookings || []).map((b) => Object.assign({}, b, { statusLabel: b.statusLabel || statusLabel(b.status) })),
        complaints: (res.data.complaints || []).map((c) => Object.assign({}, c, { statusLabel: c.statusLabel || statusLabel(c.status), teacherName: c.teacherName || '任课老师', subject: c.subject || '课程记录' }))
      });
    });
  },
  resolve(e) {
    this.setData({ resolveModal: e.currentTarget.dataset.id, replyInput: '' });
  },
  closeResolve() { this.setData({ resolveModal: null, replyInput: '' }); },
  noop() {},
  onReplyInput(e) { this.setData({ replyInput: e.detail.value || '' }); },
  confirmResolve() {
    const reply = (this.data.replyInput || '').trim();
    if (!reply) { wx.showToast({ title: '请填写处理回复', icon: 'none' }); return; }
    callCloud('complaintService', { action: 'handleComplaint', complaintId: this.data.resolveModal, status: 'resolved', adminReply: reply }).then((res) => {
      if (!res || !res.ok) { wx.showToast({ title: (res && res.error) || '处理失败', icon: 'none' }); return; }
      wx.showToast({ title: '已标记处理完成', icon: 'success' });
      this.closeResolve(); this.load();
    });
  }
});
