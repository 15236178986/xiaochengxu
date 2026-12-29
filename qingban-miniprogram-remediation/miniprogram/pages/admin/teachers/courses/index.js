const {callCloud,ensureRole}=require('../../../../utils/api');
Page({
 data:{teacherId:'',detail:null,loading:false,dataMode:'real'},
 onLoad(options){this.setData({teacherId:options.teacherId||'',dataMode:options.dataMode||'real'});},
 onShow(){if(!ensureRole('admin'))return;this.load();},
 async load(){
  if(!this.data.teacherId)return;
  this.setData({loading:true});
  try{const result=await callCloud('admin',{action:'getTeacherPanelData',dataMode:this.data.dataMode,teacherId:this.data.teacherId});if(!result.ok)throw new Error(result.message||'教师课程数据读取失败');this.setData({detail:result});}
  catch(error){wx.showModal({title:'课程数据读取失败',content:error.message||'请稍后重试',showCancel:false});}
  this.setData({loading:false});
 },
 goBack(){wx.navigateBack({delta:1});}
});
