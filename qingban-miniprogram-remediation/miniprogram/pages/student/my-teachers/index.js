const { callCloud, ensureRole, isRealAdmin } = require('../../../utils/api');

Page({
  data:{
    isRealAdmin:false,
    canWriteFavorites:true,
    teachers:[],
    loading:false
  },
  onShow(){
    if(!ensureRole('student'))return;
    const adminPreview=isRealAdmin();
    const dataMode=getApp().globalData.dataMode==='demo'?'demo':'real';
    this.setData({isRealAdmin:adminPreview,canWriteFavorites:!adminPreview||dataMode==='demo'});
    this.loadData();
  },
  async loadData(){
    this.setData({loading:true});
    const res=await callCloud('student',{action:'listMyTeachers'});
    if(res.ok)this.setData({teachers:res.teachers||[]});
    else wx.showToast({title:res.message||'我的老师加载失败',icon:'none'});
    this.setData({loading:false});
  },
  onSelectTeacher(e){
    wx.navigateTo({url:'/pages/student/detail/index?teacherId='+e.detail.teacherId});
  },
  async onToggleFavorite(e){
    if(!this.data.canWriteFavorites)return wx.showToast({title:'真实数据管理员预览仅支持查看',icon:'none'});
    const teacherId=e.detail.teacherId;
    const res=await callCloud('student',{action:'toggleFavoriteTeacher',teacherId});
    if(!res.ok)return wx.showToast({title:res.message||'移除失败',icon:'none'});
    if(!res.isFavorite)this.setData({teachers:(this.data.teachers||[]).filter(row=>row._id!==teacherId)});
    wx.showToast({title:res.message||'已更新我的老师',icon:'success'});
  },
  goNav(e){wx.reLaunch({url:e.currentTarget.dataset.url});},
  onBackToAdmin(){getApp().switchViewRole('admin');}
});
