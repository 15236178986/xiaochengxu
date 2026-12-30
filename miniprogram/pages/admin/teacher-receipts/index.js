const { callCloud } = require('../../../utils/request');
Page({
  data: { teacherId: '', receipts: [] },
  onLoad(q) { this.setData({ teacherId: (q && (q.teacherId || q.id)) || '' }); },
  onShow() { if (this.data.teacherId) this.load(); },
  load() {
    callCloud('teacherService', { action: 'getTeacherDetail', teacherId: this.data.teacherId }).then((res) => {
      if (!res || !res.ok) return;
      const now = Date.now();
      const receipts = ((res.data && res.data.receipts) || []).map((r) => {
        const exp = r.replayExpiresAt || (r.confirmedSentAt ? r.confirmedSentAt + 7 * 86400000 : 0);
        const expired = Boolean(exp && now > exp);
        return Object.assign({}, r, { replayExpired: expired, replayStatusLabel: expired ? '已过期' : '有效期内' });
      });
      this.setData({ receipts });
    });
  }
});
