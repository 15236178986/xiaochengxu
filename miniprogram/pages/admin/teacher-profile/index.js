const { callCloud } = require('../../../utils/request');
Page({
  data: { teacher: { avatarFallback: {}, wecomEmpty: {} } },
  onLoad(q) {
    callCloud('teacherService', { action: 'getTeacherDetail', teacherId: (q && (q.teacherId || q.id)) || '' }).then((res) => {
      if (res && res.ok) this.setData({ teacher: (res.data && (res.data.teacher || res.data)) || {} });
    });
  }
});