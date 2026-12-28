const { callCloud } = require('../../../utils/request');
Page({
  data: { studentId: '', bookings: [], complaints: [] },
  onLoad(q) { this.setData({ studentId: q.id }); this.load(); },
  load() {
    callCloud('studentService', { action: 'getStudentDetail', studentId: this.data.studentId }).then((res) => {
      if (res && res.ok) this.setData({ bookings: res.data.bookings || [], complaints: res.data.complaints || [] });
    });
  },
  resolve(e) {
    callCloud('complaintService', { action: 'handleComplaint', complaintId: e.currentTarget.dataset.id, status: 'resolved', adminReply: '教务已跟进处理完毕' }).then(() => this.load());
  }
});