const { callCloud } = require('../../../utils/request');
const { statusLabel } = require('../../../utils/labels');
Page({
  data: { studentId: '', bookings: [], complaints: [] },
  onLoad(q) { this.setData({ studentId: q.id }); this.load(); },
  load() {
    callCloud('studentService', { action: 'getStudentDetail', studentId: this.data.studentId }).then((res) => {
      if (res && res.ok) this.setData({ bookings: (res.data.bookings || []).map((b) => Object.assign({}, b, { statusLabel: b.statusLabel || statusLabel(b.status) })), complaints: (res.data.complaints || []).map((c) => Object.assign({}, c, { statusLabel: c.statusLabel || statusLabel(c.status), teacherName: c.teacherName || '任课老师', subject: c.subject || '课程记录' })) });
    });
  },
  resolve(e) {
    callCloud('complaintService', { action: 'handleComplaint', complaintId: e.currentTarget.dataset.id, status: 'resolved', adminReply: '教务已跟进处理完毕' }).then(() => this.load());
  }
});