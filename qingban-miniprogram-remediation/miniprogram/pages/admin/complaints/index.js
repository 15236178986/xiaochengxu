const {callCloud,ensureRole}=require('../../../utils/api');
Page({
  data:{dataMode:'real',rows:[],query:'',status:'all',loading:false,loadingMore:false,page:1,pageSize:20,total:0,totalPages:0,updatingId:'',exporting:false},
  onShow(){if(!ensureRole('admin'))return;this.setData({dataMode:'real'});this.load(true);},
  async load(reset){
    if(this.data.loading||this.data.loadingMore)return;
    const page=reset?1:this.data.page+1;
    this.setData(reset?{loading:true}:{loadingMore:true});
    try{
      const result=await callCloud('admin',{action:'listComplaints',dataMode:'real',query:this.data.query,status:this.data.status,page,pageSize:this.data.pageSize});
      if(!result.ok)throw new Error(result.message||'投诉记录读取失败');
      this.setData({dataMode:result.dataMode,rows:reset?(result.rows||[]):this.data.rows.concat(result.rows||[]),page:result.page||page,total:result.total||0,totalPages:result.totalPages||0});
    }catch(error){wx.showModal({title:'读取失败',content:error.message||'请稍后重试',showCancel:false});}
    this.setData({loading:false,loadingMore:false});
  },
  onSearchInput(e){this.setData({query:e.detail.value||''});},
  onSearch(){this.load(true);},
  onSelectStatus(e){this.setData({status:e.currentTarget.dataset.status||'all'},()=>this.load(true));},
  onNoteInput(e){const id=e.currentTarget.dataset.id;const rows=this.data.rows.map(row=>row._id===id?{...row,draftNote:e.detail.value}:row);this.setData({rows});},
  async onUpdateComplaint(e){
    const id=e.currentTarget.dataset.id,status=e.currentTarget.dataset.status;
    const row=this.data.rows.find(item=>item._id===id);
    if(!row||this.data.updatingId)return;
    this.setData({updatingId:id});
    try{
      const result=await callCloud('admin',{action:'updateComplaint',dataMode:'real',complaintId:id,status,note:row.draftNote||row.resolutionNote||''});
      if(!result.ok)throw new Error(result.message||'投诉状态更新失败');
      wx.showToast({title:'处理状态已更新',icon:'success'});
      await this.load(true);
    }catch(error){wx.showModal({title:'更新失败',content:error.message||'请稍后重试',showCancel:false});}
    this.setData({updatingId:''});
  },
  async onExport(){
    if(this.data.exporting)return;
    this.setData({exporting:true});
    try{
      const result=await callCloud('admin',{action:'exportComplaintsXlsx',dataMode:'real',query:this.data.query,status:this.data.status});
      if(!result.ok||!result.fileID)throw new Error(result.message||'未生成投诉登记表');
      wx.cloud.downloadFile({fileID:result.fileID,success:file=>wx.openDocument({filePath:file.tempFilePath,fileType:'xlsx',showMenu:true,fail:()=>wx.showToast({title:'文件已生成但打开失败',icon:'none'})}),fail:()=>wx.showToast({title:'文件下载失败',icon:'none'}),complete:()=>this.setData({exporting:false})});
    }catch(error){this.setData({exporting:false});wx.showModal({title:'导出失败',content:error.message||'请稍后重试',showCancel:false});}
  },
  onReachBottom(){if(this.data.page<this.data.totalPages)this.load(false);},
  goBack(){wx.navigateBack({delta:1});}
});
