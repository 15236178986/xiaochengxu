const {callCloud,ensureRole}=require('../../../utils/api');
const TYPES=['全部','学员','教师账号','用户账号','教师','课时包','预约/课程','邀请码','教师内部档案','投诉记录'];
Page({
 data:{dataMode:'real',query:'',objectType:'all',types:TYPES,rows:[],summary:{},page:1,pageSize:30,total:0,totalPages:0,loading:false,loadingMore:false,requestSeq:0,exporting:false},
 onShow(){if(!ensureRole('admin'))return;this.setData({dataMode:getApp().globalData.dataMode==='demo'?'demo':'real'});this.loadData(true);},
 async loadData(reset){
  if(!reset&&(this.data.loading||this.data.loadingMore))return;
  const page=reset?1:this.data.page+1,query=this.data.query,objectType=this.data.objectType;
  const requestSeq=(this.data.requestSeq||0)+1;
  this.setData({requestSeq,...(reset?{loading:true,loadingMore:false}:{loadingMore:true})});
  const result=await callCloud('admin',{action:'getOperationLogOverview',query,objectType,page,pageSize:this.data.pageSize});
  if(requestSeq!==this.data.requestSeq)return;
  if(query!==this.data.query||objectType!==this.data.objectType){this.setData({loading:false,loadingMore:false});return;}
  if(result.ok)this.setData({
   dataMode:result.dataMode,rows:reset?(result.rows||[]):this.data.rows.concat(result.rows||[]),
   summary:result.summary||{},page:result.page||page,total:result.total||0,totalPages:result.totalPages||0
  });
  else wx.showToast({title:result.message||'操作记录读取失败',icon:'none'});
  this.setData({loading:false,loadingMore:false});
 },
 onSearchInput(e){this.setData({query:e.detail.value});},
 onSearch(){this.loadData(true);},
 onClearSearch(){this.setData({query:''},()=>this.loadData(true));},
 onFilterType(e){const objectType=e.currentTarget.dataset.type||'all';this.setData({objectType},()=>this.loadData(true));},
 onReachBottom(){if(this.data.page<this.data.totalPages)this.loadData(false);},
 async onExport(){
  if(this.data.exporting)return;this.setData({exporting:true});
  try{
   const result=await callCloud('admin',{action:'exportOperationLogXlsx',query:this.data.query,objectType:this.data.objectType});
   if(!result.ok||!result.fileID)throw new Error(result.message||'未生成操作记录表格');
   wx.cloud.downloadFile({fileID:result.fileID,success:r=>wx.openDocument({filePath:r.tempFilePath,fileType:'xlsx',showMenu:true,fail:()=>wx.showToast({title:'文件已生成但打开失败',icon:'none'})}),fail:()=>wx.showToast({title:'文件下载失败',icon:'none'}),complete:()=>this.setData({exporting:false})});
  }catch(error){this.setData({exporting:false});wx.showModal({title:'导出失败',content:error.message||'请稍后重试',showCancel:false});}
 },
 goBack(){wx.navigateBack({delta:1});}
});
