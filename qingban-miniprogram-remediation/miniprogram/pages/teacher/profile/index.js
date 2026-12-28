const {callCloud,ensureRole,isRealAdmin}=require('../../../utils/api');
const { resolveCloudMedia } = require('../../../utils/cloudMedia');
Page({
 data:{isRealAdmin:false,isDemoPreview:false,canEditProfile:false,profileLoadError:'',name:'',schoolTag:'',gradeYear:'',education:'',degree:'',teachingExperience:'',specialties:[],specialtiesText:'',subjects:[],grades:[],gradesText:'',tagline:'',bio:'',availableSlots:[],availableSlotsText:'',highlights:[],highlightsText:'',themeColor:'#0F766E',photoUrl:'',portfolioImages:[],portfolioVideos:[]},
 onShow(){
  const adminPreview=isRealAdmin();
  if(!ensureRole('teacher'))return;
  const app=getApp();
  const dataMode=app.globalData.dataMode==='demo'?'demo':'real';
  if(adminPreview&&!app.globalData.previewTeacherId){
    wx.showModal({title:'未选择教师',content:'请先在教师管理中选择一位教师，再进入资料预览。',showCancel:false,success:()=>wx.reLaunch({url:'/pages/admin/teachers/index'})});
    return;
  }
  const isDemoPreview=adminPreview&&dataMode==='demo';
  this.setData({isRealAdmin:adminPreview,isDemoPreview,canEditProfile:!adminPreview||isDemoPreview,profileLoadError:''});
  return this.loadProfile();
 },
 async loadProfile(){
  const r=await callCloud('teacher',{action:'getDashboard'});
  if(!r.ok||!r.teacher){this.setData({profileLoadError:r.message||'未能读取当前教师资料，请返回后重试'});return false;}
  const t=r.teacher;
  const images=Array.isArray(t.portfolioImages)&&t.portfolioImages.length?t.portfolioImages:(t.photoUrl?[{id:'legacy-photo',url:t.photoUrl,title:'形象照',sortOrder:0}]:[]);
  const videos=Array.isArray(t.portfolioVideos)&&t.portfolioVideos.length?t.portfolioVideos:(t.videoUrl?[{id:'legacy-video',title:t.videoTitle||'原试讲视频',description:'',url:t.videoUrl,code:t.videoCode||'',duration:t.videoDuration||'',coverUrl:t.videoCoverUrl||'',sortOrder:0}]:[]);
  const [displayImages,displayVideos]=await Promise.all([resolveCloudMedia(images,['url']),resolveCloudMedia(videos,['coverUrl'])]);
  this.setData({profileLoadError:'',name:t.name||'',schoolTag:t.schoolTag||'',gradeYear:t.gradeYear||'',education:t.education||'',degree:t.degree||'',teachingExperience:t.teachingExperience||'',specialties:Array.isArray(t.specialties)?t.specialties:[],specialtiesText:(t.specialties||[]).join('、'),subjects:Array.isArray(t.subjects)?t.subjects:[],grades:Array.isArray(t.grades)?t.grades:[],gradesText:(t.grades||[]).join('、'),tagline:t.tagline||'',bio:t.bio||'',availableSlots:Array.isArray(t.availableSlots)?t.availableSlots:[],availableSlotsText:(t.availableSlots||[]).join('、'),highlights:Array.isArray(t.highlights)?t.highlights:[],highlightsText:(t.highlights||[]).join('、'),themeColor:t.themeColor||'#0F766E',photoUrl:displayImages[0]?.displayUrl||displayImages[0]?.url||t.photoUrl||'',portfolioImages:displayImages,portfolioVideos:displayVideos});
  return true;
 },
 onEditProfile(){
  if(!this.data.canEditProfile)return wx.showToast({title:'真实数据管理员预览仅支持查看',icon:'none'});
  wx.navigateTo({url:'/pages/teacher/profile-edit/index'});
 },
 onCopyVideoLink(e){
  const video=(this.data.portfolioVideos||[]).find(item=>item.id===e.currentTarget.dataset.id);
  if(!video||!video.url)return;
  const text=video.code?video.url+' 提取码：'+video.code:video.url;
  wx.setClipboardData({data:text,success:()=>wx.showToast({title:video.code?'已复制链接与提取码':'已复制视频链接',icon:'success'})});
 },
 goNav(e){wx.reLaunch({url:e.currentTarget.dataset.url});},
 onBackToAdmin(){getApp().switchViewRole('admin');}
});
