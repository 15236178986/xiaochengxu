'use strict';
const { callCloud } = require('../../../utils/request');

Page({
  data: { teacherId: '', courseTab: 'regular', bookings: [], filtered: [] },
  onLoad(query) {
    this.setData({ teacherId: query.teacherId || '' });
  },
  onShow() { this.loadData(); },
  loadData() {
    callCloud('teacherService', { action: 'getTeacherDetail', teacherId: this.data.teacherId }).then((res) => {
      if (res && res.ok && res.data) {
        const bookings = res.data.bookings || [];
        this.setData({ bookings });
        this.applyFilter(bookings, this.data.courseTab);
      }
    });
  },
  switchTab(e) {
    const courseTab = e.currentTarget.dataset.tab;
    this.setData({ courseTab });
    this.applyFilter(this.data.bookings, courseTab);
  },
  applyFilter(bookings, tab) {
    const filtered = bookings.filter((b) => (tab === 'trial' ? b.type === 'trial' : b.type !== 'trial'));
    this.setData({ filtered });
  }
});
