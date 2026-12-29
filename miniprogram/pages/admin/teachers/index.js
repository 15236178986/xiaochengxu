const { callCloud } = require('../../../utils/request');
Page({
  data: { tab: 'normal', list: [], selected: null, deepLinkTeacherId: '' },
  onLoad(query) { this.setData({ deepLinkTeacherId: query.teacherId || '' }); },
  onShow() { this.load(); },
  switchTab(e) { this.setData({ tab: e.currentTarget.dataset.tab }); this.load(); },
  load() {
    callCloud('teacherService', { action: 'listTeachers', tab: this.data.tab }).then((res) => {
      if (res && res.ok) {
        const list = res.data || [];
        const selected = this.data.deepLinkTeacherId ? (list.find(item => item.teacherId === this.data.deepLinkTeacherId) || null) : this.data.selected;
        this.setData({ list, selected, deepLinkTeacherId: '' });
      }
    });
  },
  openModal(e) { this.setData({ selected: e.currentTarget.dataset.item }); },
  closeModal() { this.setData({ selected: null }); },
  noop() {},
  setStatus(e) {
    callCloud('teacherService', { action: 'updateTeacherStatus', teacherId: this.data.selected.teacherId, status: e.currentTarget.dataset.status }).then(() => { this.closeModal(); this.load(); });
  },
  setLevel() {
    const levels = ['A', 'B', 'C', 'D'];
    wx.showActionSheet({ itemList: levels, success: (res) => {
      callCloud('teacherService', { action: 'updateTeacherLevel', teacherId: this.data.selected.teacherId, level: levels[res.tapIndex] }).then(() => { this.closeModal(); this.load(); });
    }});
  },
  setGift() {
    callCloud('teacherService', { action: 'setGiftQuota', teacherId: this.data.selected.teacherId, giftQuotaHours: 3 }).then(() => { this.closeModal(); this.load(); });
  },
  regretDelete() {
    callCloud('teacherService', { action: 'softDeleteTeacher', teacherId: this.data.selected.teacherId }).then(() => { this.closeModal(); this.load(); });
  },
  goLevel3(e) { wx.navigateTo({ url: '/pages/admin/' + e.currentTarget.dataset.page + '/index?id=' + this.data.selected.teacherId }); }
});