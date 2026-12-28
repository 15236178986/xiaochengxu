const { callCloud, ensureRole, isRealAdmin } = require('../../../utils/api');

Page({
  data: {
    isRealAdmin: false,
    canWriteFavorites: true,
    subjects: ['全部', '数学', '英语', '物理', '化学'],
    activeSubject: '全部',
    keyword: '',
    teachers: [],
    quota: { trialUsedCount: 0, trialQuota: 0, trialCap: 6, trialLocked: false }
  },
  onShow() {
    if (!ensureRole('student')) return;
    const adminPreview=isRealAdmin();
    const dataMode=getApp().globalData.dataMode==='demo'?'demo':'real';
    this.setData({ isRealAdmin:adminPreview, canWriteFavorites:!adminPreview||dataMode==='demo' });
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
  async onToggleFavorite(e) {
    if(!this.data.canWriteFavorites)return wx.showToast({title:'真实数据管理员预览仅支持查看',icon:'none'});
    const teacherId=e.detail.teacherId;
    const res=await callCloud('student',{action:'toggleFavoriteTeacher',teacherId});
    if(!res.ok)return wx.showToast({title:res.message||'收藏操作失败',icon:'none'});
    this.setData({teachers:(this.data.teachers||[]).map(teacher=>teacher._id===teacherId?{...teacher,isFavorite:res.isFavorite,favoriteLabel:res.isFavorite?'已收藏':'收藏老师'}:teacher)});
    wx.showToast({title:res.message||'收藏状态已更新',icon:'success'});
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
