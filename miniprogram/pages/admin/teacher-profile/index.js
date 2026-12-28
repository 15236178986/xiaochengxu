const { callCloud } = require('../../../utils/request');
Page({
  data: { teacher: { avatarFallback: {}, wecomEmpty: {} } },
  onLoad(q) {
    callCloud('teacherService', { action: 'getTeacherDetail', teacherId: q.id }).then((res) => {
      if (res && res.ok) this.setData({ teacher: res.data.teacher });
    });
  }
});