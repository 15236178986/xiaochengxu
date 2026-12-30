'use strict';
const { callCloud } = require('../../../utils/request');
const { statusLabel } = require('../../../utils/labels');

Page({
  data: { teacherId: '', courseTab: 'regular', bookings: [], filtered: [] },
  onLoad(query) {
    this.setData({ teacherId: (query && (query.teacherId || query.id)) || '' });
  },
  onShow() { this.loadData(); },
  loadData() {
    callCloud('teacherService', { action: 'getTeacherDetail', teacherId: this.data.teacherId }).then((res) => {
      if (res && res.ok && res.data) {
        const bookings = (res.data.bookings || []).map((b) => Object.assign({}, b, { statusLabel: b.statusLabel || statusLabel(b.status) }));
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
    const filtered = bookings.filter((b) => ((b.type || b.courseType) === 'trial' ? tab === 'trial' : tab !== 'trial'));
    this.setData({ filtered });
  }
});
