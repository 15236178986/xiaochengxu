const {callCloud,ensureRole}=require('../../../../utils/api');
const {resolveCloudMedia}=require('../../../../utils/cloudMedia');
Page({
 data:{teacherId:'',teacher:null,loading:false,dataMode:'real'},
 onLoad(options){this.setData({teacherId:options.teacherId||'',dataMode:options.dataMode||'real'});},
 onShow(){if(!ensureRole('admin'))return;this.load();},
 async load(){
  if(!this.data.teacherId)return;
  this.setData({loading:true});
  try{
   const result=await callCloud('admin',{action:'getTeacherPanelData',dataMode:this.data.dataMode,teacherId:this.data.teacherId});
   if(!result.ok)throw new Error(result.message||'教师资料读取失败');
   const teacher=result.teacher||{};
   const [images,videos]=await Promise.all([
    resolveCloudMedia(teacher.portfolioImages||[],['url']),
    resolveCloudMedia(teacher.portfolioVideos||[],['coverUrl'])
   ]);
   this.setData({teacher:{...teacher,portfolioImages:images,portfolioVideos:videos,subjectsText:(teacher.subjects||[]).join(' / '),gradesText:(teacher.grades||[]).join(' / ')||'未填写',specialtiesText:(teacher.specialties||[]).join(' / ')||'未填写'}});
  }catch(error){wx.showModal({title:'教师资料读取失败',content:error.message||'请稍后重试',showCancel:false});}
  this.setData({loading:false});
 },
 onCopy(e){wx.setClipboardData({data:e.currentTarget.dataset.text||''});},
 goBack(){wx.navigateBack({delta:1});}
});
