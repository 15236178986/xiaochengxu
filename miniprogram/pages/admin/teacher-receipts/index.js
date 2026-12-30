const { callCloud } = require('../../../utils/request');
Page({
  data: { receipts: [] },
  onLoad(q) {
    callCloud('teacherService', { action: 'getTeacherDetail', teacherId: (q && (q.teacherId || q.id)) || '' }).then((res) => {
      if (res && res.ok) this.setData({ receipts: res.data.receipts || [] });
    });
  }
});