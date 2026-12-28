const { callCloud } = require('../../../utils/request');
Page({
  data: { studentId: '', packages: [] },
  onLoad(q) { this.setData({ studentId: q.id }); this.load(); },
  load() {
    callCloud('studentService', { action: 'getStudentDetail', studentId: this.data.studentId }).then((res) => {
      if (res && res.ok) this.setData({ packages: res.data.packages || [] });
    });
  },
  topUp(e) {
    callCloud('studentService', { action: 'topUpPackage', packageId: e.currentTarget.dataset.id, deltaLessons: 2, note: '管理端追加录 2 课时' }).then(() => this.load());
  }
});