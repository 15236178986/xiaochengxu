const { callCloud, ensureRole, isRealAdmin } = require('../../../utils/api');

Page({
  data: {
    isRealAdmin: false,
    subjects: ['全部', '数学', '英语', '物理', '化学'],
    activeSubject: '全部',
    keyword: '',
    teachers: [],
    quota: { trialUsedCount: 0, trialQuota: 0, trialCap: 6, trialLocked: false }
  },
  onShow() {
    if (!ensureRole('student')) return;
    this.setData({ isRealAdmin: isRealAdmin() });
    this.loadData();
  },
  async loadData() {
    const res = await callCloud('student', {
      action: 'listTeachers',
      subject: this.data.activeSubject,
      keyword: this.data.keyword
    });
    if (res.ok) {
      this.setData({ teachers: res.teachers || [], quota: res.quota || this.data.quota });
    }
  },
  onSelectSubject(e) {
    this.setData({ activeSubject: e.currentTarget.dataset.subject });
    this.loadData();
  },
  onKeywordInput(e) {
    this.setData({ keyword: e.detail.value });
  },
  onClearKeyword() {
    this.setData({ keyword: '' });
    this.loadData();
  },
  onSearch() {
    this.loadData();
  },
  onSelectTeacher(e) {
    const id = e.detail.teacherId;
    wx.navigateTo({ url: `/pages/student/detail/index?teacherId=${id}` });
  },
  goNav(e) {
    wx.reLaunch({ url: e.currentTarget.dataset.url });
  },
  onBackToAdmin() {
    getApp().switchViewRole('admin');
  }
});
