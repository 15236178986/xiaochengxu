const { callCloud } = require('../../../utils/request');
Page({
  data: { studentId: '', student: {}, trialCap: 6 },
  onLoad(q) { this.setData({ studentId: (q && q.id) || '' }); },
  onShow() { if (this.data.studentId) this.load(); },
  load() {
    callCloud('studentService', { action: 'getStudentDetail', studentId: this.data.studentId }).then((res) => {
      if (res && res.ok && res.data && res.data.student) {
        const stu = res.data.student;
        this.setData({ student: stu, trialCap: Number(stu.trialCap || 6) });
      }
    });
  }
});
