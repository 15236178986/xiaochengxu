const { callCloud } = require('../../../utils/request');
Page({
  data: { teacherId: '', teacher: { avatarFallback: {}, wecomEmpty: {} } },
  onLoad(q) { this.setData({ teacherId: (q && (q.teacherId || q.id)) || '' }); },
  onShow() { if (this.data.teacherId) this.load(); },
  load() {
    callCloud('teacherService', { action: 'getTeacherDetail', teacherId: this.data.teacherId }).then((res) => {
      if (res && res.ok) this.setData({ teacher: (res.data && (res.data.teacher || res.data)) || {} });
    });
  }
});
