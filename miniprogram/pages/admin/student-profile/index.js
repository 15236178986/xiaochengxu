const { callCloud } = require('../../../utils/request');
Page({
  data: { student: {} },
  onLoad(q) {
    callCloud('studentService', { action: 'getStudentDetail', studentId: q.id }).then((res) => {
      if (res && res.ok) this.setData({ student: res.data.student });
    });
  }
});