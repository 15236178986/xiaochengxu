const {callCloud,ensureRole,isRealAdmin}=require('../../../utils/api');
const {resolveCloudMedia}=require('../../../utils/cloudMedia');

Page({
  data:{
    isRealAdmin:false,
    canWriteStudentActions:true,
    teachers:[],
    selectedTeacherId:'',
    favoriteTeacherIds:[],
    loading:false
  },
  onShow(){
    if(!ensureRole('student'))return;
    const adminPreview=isRealAdmin();
    const isDemoPreview=adminPreview&&getApp().globalData.dataMode==='demo';
    this.setData({isRealAdmin:adminPreview,canWriteStudentActions:!adminPreview||isDemoPreview});
    this.loadData();
  },
  async loadData(){
    if(this.data.loading)return;
    this.setData({loading:true});
    const result=await callCloud('student',{action:'listMyTeachers'});
    if(!result.ok){
      this.setData({teachers:[],loading:false});
      wx.showToast({title:result.message||'加载我的老师失败',icon:'none'});
      return;
    }
    const teachers=await Promise.all((result.teachers||[]).map(async teacher=>{
      const [images,videos]=await Promise.all([
        resolveCloudMedia(teacher.portfolioImages||[],['url']),
        resolveCloudMedia(teacher.portfolioVideos||[],['coverUrl'])
      ]);
      const firstImage=images[0]||{};
      const firstVideo=videos[0]||{};
      return {
        ...teacher,
        portfolioImages:images,
        portfolioVideos:videos,
        photoUrl:firstImage.displayUrl||firstImage.url||teacher.photoUrl||'',
        videoCoverUrl:firstVideo.displayCoverUrl||firstVideo.coverUrl||teacher.videoCoverUrl||''
      };
    }));
    this.setData({
      teachers,
      selectedTeacherId:result.selectedTeacherId||'',
      favoriteTeacherIds:result.favoriteTeacherIds||[],
      loading:false
    });
  },
  onOpenTeacherDetail(e){
    const teacherId=(e&&e.currentTarget&&e.currentTarget.dataset.id)||(e&&e.detail&&e.detail.teacherId);
    if(!teacherId)return;
    wx.navigateTo({url:`/pages/student/detail/index?teacherId=${teacherId}`});
  },
  onBookTrial(e){
    const teacherId=e.detail.teacherId;
    wx.navigateTo({url:`/pages/student/detail/index?teacherId=${teacherId}&bookingType=trial`});
  },
  async onChooseTeacher(e){
    const teacherId=e.detail.teacherId;
    const result=await callCloud('student',{action:'selectTeacher',teacherId});
    if(!result.ok)return wx.showToast({title:result.message||'选择失败',icon:'none'});
    wx.showToast({title:'已选择该老师',icon:'success'});
    this.loadData();
  },
  async onClearSelectedTeacher(e){
    const teacherId=e.detail.teacherId;
    const result=await callCloud('student',{action:'clearSelectedTeacher',teacherId});
    if(!result.ok)return wx.showToast({title:result.message||'取消选择失败',icon:'none'});
    wx.showToast({title:'已取消选择',icon:'success'});
    this.loadData();
  },
  async onToggleFavorite(e){
    const teacherId=e.detail.teacherId;
    const result=await callCloud('student',{action:'toggleFavoriteTeacher',teacherId});
    if(!result.ok)return wx.showToast({title:result.message||'收藏操作失败',icon:'none'});
    wx.showToast({title:result.isFavorite?'已收藏':'已取消收藏',icon:'success'});
    this.loadData();
  },
  onOpenPackages(){
    wx.navigateTo({url:'/pages/student/packages/index'});
  },
  goNav(e){
    const url=e.currentTarget.dataset.url;
    if(url&&url!=='/pages/student/my-teachers/index')wx.reLaunch({url});
  },
  onBackToAdmin(){
    getApp().switchViewRole('admin');
  }
});
