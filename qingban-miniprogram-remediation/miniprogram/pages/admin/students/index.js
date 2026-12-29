const {callCloud,ensureRole}=require('../../../utils/api');
Page({
 data:{rows:[],query:'',status:'all',sort:'updatedAt',sortLabel:'最近更新',sortOptions:['最近更新','姓名','预约数量','课时余额','待处理投诉'],page:1,pageSize:20,total:0,totalPages:0,loading:false,loadingMore:false,selected:null,detail:null,showManager:false,busy:false,dataMode:'real',validUntil:''},
 onShow(){if(!ensureRole('admin'))return;this.setData({dataMode:getApp().globalData.dataMode==='demo'?'demo':'real'});this.load(true);},
 async load(reset){
  if(this.data.loading||this.data.loadingMore)return;
  const page=reset?1:this.data.page+1;
  this.setData(reset?{loading:true}:{loadingMore:true});
  try{
   const result=await callCloud('admin',{action:'getStudentManagementList',query:this.data.query,status:this.data.status,sort:this.data.sort,page,pageSize:this.data.pageSize});
   if(!result.ok)throw new Error(result.message||'学员列表读取失败');
   this.setData({dataMode:result.dataMode,rows:reset?(result.rows||[]):this.data.rows.concat(result.rows||[]),page:result.page||page,total:result.total||0,totalPages:result.totalPages||0});
  }catch(error){wx.showModal({title:'学员列表读取失败',content:error.message||'请稍后重试',showCancel:false});}
  this.setData({loading:false,loadingMore:false});
 },
 onSearchInput(e){this.setData({query:e.detail.value||''});},
 onSearch(){this.load(true);},
 onSelectStatus(e){this.setData({status:e.currentTarget.dataset.status||'all'},()=>this.load(true));},
 onSortChange(e){const values=['updatedAt','name','bookings','remainingLessons','pendingComplaints'];const labels=this.data.sortOptions;const index=Number(e.detail.value)||0;this.setData({sort:values[index],sortLabel:labels[index]},()=>this.load(true));},
 onReachBottom(){if(this.data.page<this.data.totalPages)this.load(false);},
 async onOpenManager(e){
  const studentId=e.currentTarget.dataset.id;
  try{
   const detail=await callCloud('admin',{action:'getStudentPanelData',studentId});
   if(!detail.ok)throw new Error(detail.message||'学员详情读取失败');
   this.setData({selected:this.data.rows.find(row=>row._id===studentId)||null,detail,showManager:true,validUntil:detail.student.validUntil||''});
  }catch(error){wx.showModal({title:'详情读取失败',content:error.message||'请稍后重试',showCancel:false});}
 },
 noop(){},
 onValidUntilChange(e){this.setData({validUntil:e.detail.value||''});},
 async onAccountAccess(e){
  if(this.data.busy)return;
  const accessAction=e.currentTarget.dataset.action,student=this.data.selected;
  if(!student)return;
  if(accessAction==='renew'&&!this.data.validUntil)return wx.showToast({title:'请选择续期截止日期',icon:'none'});
  const title=accessAction==='disable'?'停用学员账号':'恢复学员账号并续期';
  const content=accessAction==='disable'?'停用后将禁止登录、冻结剩余正课课时，并取消尚未开始的预约；已上完课程的回执与家长确认流程不受影响。':'恢复登录并恢复因账号停用而冻结的剩余正课课时；已取消预约不会自动恢复。';
  wx.showModal({title,content,confirmText:'确认',success:async modal=>{
   if(!modal.confirm)return;
   this.setData({busy:true});
   try{
    const result=await callCloud('admin',{action:'setAccountAccess',userId:student._id,accessAction,validUntil:this.data.validUntil});
    if(!result.ok)throw new Error(result.message||'账号状态调整失败');
    wx.showToast({title:result.message||'账号状态已更新',icon:'success'});
    await this.load(true);await this.onOpenManager({currentTarget:{dataset:{id:student._id}}});
   }catch(error){wx.showModal({title:'操作失败',content:error.message||'请稍后重试',showCancel:false});}
   this.setData({busy:false});
  }});
 },
 onCloseManager(){this.setData({selected:null,detail:null,showManager:false});},
 onOpenPanel(e){
  const page=e.currentTarget.dataset.page;
  const id=this.data.selected&&this.data.selected._id;
  if(!id)return;
  const routes={profile:'/pages/admin/students/profile/index',courses:'/pages/admin/students/courses/index',bookings:'/pages/admin/students/bookings/index'};
  if(!routes[page])return;
  wx.navigateTo({url:routes[page]+'?studentId='+encodeURIComponent(id)});
 },
 async onQuotaAction(e){
  if(this.data.busy)return;
  const action=e.currentTarget.dataset.action,studentId=this.data.selected&&this.data.selected._id;
  if(!studentId)return;
  const map={trial:{action:'adjustStudentQuota',title:'追加试课额度'},compensation:{action:'adjustCompTrialQuota',title:'发放补偿试课额度'},gift:{action:'adjustManagementGiftQuota',title:'发放管理赠课'}};
  const config=map[action];if(!config)return;
  wx.showModal({title:config.title,content:'确认增加1次/1节？该操作会写入额度操作记录。',success:async modal=>{
   if(!modal.confirm)return;
   this.setData({busy:true});
   try{
    const payload={action:config.action,studentId,delta:1,trialQuotaDelta:1,requestId:'st_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,10)};
    const result=await callCloud('admin',payload);
    if(!result.ok)throw new Error(result.message||'额度调整失败');
    wx.showToast({title:result.message||'已完成',icon:'success'});
    await this.onOpenManager({currentTarget:{dataset:{id:studentId}}});
    this.load(true);
   }catch(error){wx.showModal({title:'操作失败',content:error.message||'请稍后重试',showCancel:false});}
   this.setData({busy:false});
  }});
 },
 onDeleteMiscreated(){
  const studentId=this.data.selected&&this.data.selected._id;if(!studentId||this.data.busy)return;
  wx.showModal({title:'删除误创建学员',content:'仅当学员没有预约、课程、课时包等关联业务时可删除。正常停用不应使用删除。数据库保留原始记录与操作历史。',confirmText:'确认删除',confirmColor:'#b91c1c',success:async modal=>{
   if(!modal.confirm)return;
   this.setData({busy:true});
   try{const result=await callCloud('admin',{action:'deleteMiscreatedStudent',studentId});if(!result.ok)throw new Error(result.message||'不符合误创建删除条件');this.setData({showManager:false,selected:null,detail:null});wx.showToast({title:'已移出业务列表',icon:'success'});this.load(true);}
   catch(error){wx.showModal({title:'删除未执行',content:error.message||'该学员仍有关联业务记录',showCancel:false});}
   this.setData({busy:false});
  }});
 },
 goBack(){wx.navigateBack({delta:1});}
});
