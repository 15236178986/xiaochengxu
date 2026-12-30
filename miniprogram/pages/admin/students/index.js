const { callCloud } = require('../../../utils/request');
Page({
  data: { tab: 'list', list: [], selected: null },
  onShow() { this.load(); },
  switchTab(e) { this.setData({ tab: e.currentTarget.dataset.tab }); },
  load() {
    callCloud('studentService', { action: 'listStudents' }).then((res) => {
      if (res && res.ok) this.setData({ list: res.data || [] });
    });
  },
  openModal(e) { this.setData({ selected: e.currentTarget.dataset.item }); },
  closeModal() { this.setData({ selected: null }); },
  noop() {},
  regretDelete() {
    callCloud('studentService', { action: 'softDeleteStudent', studentId: this.data.selected.studentId }).then(() => { this.closeModal(); this.load(); });
  },
  goLevel3(e) { const map = { 'student-profile': '/pages/admin/student-profile/index', 'student-packages': '/pages/admin/student-packages/index', 'student-bookings': '/pages/admin/student-bookings/index' }; const target = map[e.currentTarget.dataset.page]; if (target && this.data.selected) wx.navigateTo({ url: target + '?id=' + this.data.selected.studentId }); }
});
