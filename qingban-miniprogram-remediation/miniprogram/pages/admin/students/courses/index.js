const {callCloud,ensureRole}=require('../../../../utils/api');
Page({
 data:{studentId:'',detail:null,loading:false},
 onLoad(options){this.setData({studentId:options.studentId||''});},
 onShow(){if(!ensureRole('admin'))return;this.load();},
 async load(){
  if(!this.data.studentId)return;
  this.setData({loading:true});
  try{const result=await callCloud('admin',{action:'getStudentPanelData',studentId:this.data.studentId});if(!result.ok)throw new Error(result.message||'学员详情读取失败');this.setData({detail:result});}
  catch(error){wx.showModal({title:'详情读取失败',content:error.message||'请稍后重试',showCancel:false});}
  this.setData({loading:false});
 },
 goBack(){wx.navigateBack({delta:1});}
});
