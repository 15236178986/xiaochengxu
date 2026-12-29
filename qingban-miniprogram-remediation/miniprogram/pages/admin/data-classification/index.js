const {callCloud,ensureRole}=require('../../../utils/api');
Page({
 data:{summary:{},collections:[],anomalies:[],loading:false,exporting:false,checkedAt:''},
 onShow(){if(!ensureRole('admin'))return;this.load();},
 async load(){
  this.setData({loading:true});
  try{
   const result=await callCloud('admin',{action:'getDataClassificationOverview'});
   if(!result.ok)throw new Error(result.message||'数据分类核查失败');
   this.setData({summary:result.summary||{},collections:Object.entries(result.collections||{}).map(([name,value])=>({name,...value})),anomalies:result.anomalies||[],checkedAt:result.checkedAt||''});
  }catch(error){wx.showModal({title:'核查失败',content:error.message||'请稍后重试',showCancel:false});}
  this.setData({loading:false});
 },
 async onExport(){
  if(this.data.exporting)return;
  this.setData({exporting:true});
  try{
   const result=await callCloud('admin',{action:'exportDataClassificationXlsx'});
   if(!result.ok||!result.fileID)throw new Error(result.message||'未生成核查表');
   wx.cloud.downloadFile({fileID:result.fileID,success:file=>wx.openDocument({filePath:file.tempFilePath,fileType:'xlsx',showMenu:true}),fail:()=>wx.showToast({title:'文件下载失败',icon:'none'}),complete:()=>this.setData({exporting:false})});
  }catch(error){this.setData({exporting:false});wx.showModal({title:'导出失败',content:error.message||'请稍后重试',showCancel:false});}
 },
 goBack(){wx.navigateBack({delta:1});}
});
