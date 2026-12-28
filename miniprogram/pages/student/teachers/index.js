const { callCloud } = require('../../../utils/request');
Page({
  data: { list: [] },
  onShow() { this.load(''); },
  onSearch(e) { this.load(e.detail.value); },
  load(keyword) {
    callCloud('teacherService', { action: 'listTeachers', keyword }).then((res) => {
      if (res && res.ok) this.setData({ list: res.data || [] });
    });
  },
  openTeacher(e) { wx.navigateTo({ url: '/pages/student/teacher-detail/index?id=' + e.currentTarget.dataset.id }); }
});