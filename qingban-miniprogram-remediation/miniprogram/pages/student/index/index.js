const { callCloud, ensureRole, isRealAdmin } = require('../../../utils/api');

Page({
  data: {
    isRealAdmin: false,
    canWriteStudentActions: true,
    subjects: ['全部', '数学', '英语', '物理', '化学'],
    activeSubject: '全部',
    keyword: '',
    teachers: [],
    quota: { trialUsedCount: 0, trialQuota: 0, trialCap: 6, trialLocked: false }
  },
  onShow() {
    if (!ensureRole('student')) return;
    const adminPreview=isRealAdmin();
    const isDemoPreview=adminPreview&&getApp().globalData.dataMode==='demo';
    this.setData({ isRealAdmin:adminPreview,canWriteStudentActions:!adminPreview||isDemoPreview });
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
  onBookTrial(e) {
    const id=e.detail.teacherId;
    wx.navigateTo({url:`/pages/student/detail/index?teacherId=${id}&bookingType=trial`});
  },
  async onChooseTeacher(e) {
    const teacherId=e.detail.teacherId;
    const result=await callCloud('student',{action:'selectTeacher',teacherId});
    if(!result.ok)return wx.showToast({title:result.message||'选择失败',icon:'none'});
    wx.showToast({title:'已选择该老师',icon:'success'});
    this.loadData();
  },
  async onClearSelectedTeacher(e) {
    const teacherId=e.detail.teacherId;
    const result=await callCloud('student',{action:'clearSelectedTeacher',teacherId});
    if(!result.ok)return wx.showToast({title:result.message||'取消失败',icon:'none'});
    wx.showToast({title:'已取消选择',icon:'success'});
    this.loadData();
  },
  async onToggleFavorite(e) {
    const teacherId=e.detail.teacherId;
    const result=await callCloud('student',{action:'toggleFavoriteTeacher',teacherId});
    if(!result.ok)return wx.showToast({title:result.message||'操作失败',icon:'none'});
    wx.showToast({title:result.isFavorite?'已收藏':'已取消收藏',icon:'success'});
    this.loadData();
  },
  goNav(e) {
    wx.reLaunch({ url: e.currentTarget.dataset.url });
  },
  onBackToAdmin() {
    getApp().switchViewRole('admin');
  }
});
