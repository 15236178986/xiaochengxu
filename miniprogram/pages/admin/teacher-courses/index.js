const { callCloud } = require('../../../utils/request');
Page({
  data: { bookings: [] },
  onLoad(q) {
    callCloud('teacherService', { action: 'getTeacherDetail', teacherId: q.id }).then((res) => {
      if (res && res.ok) this.setData({ bookings: res.data.bookings || [] });
    });
  }
});