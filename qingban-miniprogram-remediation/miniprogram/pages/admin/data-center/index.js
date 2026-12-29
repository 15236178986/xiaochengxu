const {callCloud,ensureRole}=require('../../../utils/api');
const TABS=[
 {key:'studentOrders',label:'学生订单'},
 {key:'teacherOrders',label:'教师订单'},
 {key:'studentCourses',label:'学生课程'},
 {key:'teacherCourses',label:'教师课程'}
];
Page({
 data:{tabs:TABS,pageType:'studentOrders',dataMode:'real',summary:{},categoryStats:{},currentStats:{},rows:[],studentRows:[],teacherRows:[],query:'',page:1,pageSize:20,total:0,totalPages:0,loading:false,loadingMore:false,requestSeq:0,exporting:false,showDetail:false,detail:null,studentDetail:null,showStudentDetail:false},
 onShow(){if(!ensureRole('admin'))return;this.setData({dataMode:'real'});this.loadData(true);},
 async loadData(reset){
  if(!reset&&(this.data.loading||this.data.loadingMore))return;
  const page=reset?1:this.data.page+1;
  const pageType=this.data.pageType;
  const query=this.data.query;
  const requestSeq=(this.data.requestSeq||0)+1;
  this.setData({requestSeq,...(reset?{loading:true,loadingMore:false}:{loadingMore:true})});
  try{
   const result=await callCloud('admin',{action:'getDataCenter',dataMode:'real',pageType,page,pageSize:this.data.pageSize,query});
   if(requestSeq!==this.data.requestSeq)return;
   if(pageType!==this.data.pageType||query!==this.data.query)return;
   if(result.ok){
    this.setData({
     dataMode:result.dataMode,summary:result.summary||{},categoryStats:result.categoryStats||{},currentStats:(result.categoryStats&&result.categoryStats[pageType])||{},
     rows:reset?(result.rows||[]):this.data.rows.concat(result.rows||[]),
     studentRows:result.studentRows||[],teacherRows:result.teacherRows||[],
     page:result.page||page,total:result.total||0,totalPages:result.totalPages||0
    });
   }else wx.showModal({title:'数据中心读取失败',content:result.message||'请检查云函数和数据集合配置',showCancel:false});
  }catch(error){
   if(requestSeq===this.data.requestSeq)wx.showModal({title:'数据中心暂时无法打开',content:error.message||'读取数据失败，请检查网络、云函数和数据集合配置',showCancel:false});
  }finally{
   if(requestSeq===this.data.requestSeq)this.setData({loading:false,loadingMore:false});
  }
 },
 onSelectTab(e){const pageType=e.currentTarget.dataset.key;if(!TABS.some(x=>x.key===pageType))return;this.setData({pageType},()=>this.loadData(true));},
 onSearchInput(e){this.setData({query:e.detail.value});},
 onSearch(){this.loadData(true);},
 onClearSearch(){this.setData({query:''},()=>this.loadData(true));},
 onReachBottom(){if(this.data.page<this.data.totalPages)this.loadData(false);},
 onOpenOperationLog(){wx.navigateTo({url:'/pages/admin/operation-log/index'});},
 onOpenComplaints(){wx.navigateTo({url:'/pages/admin/complaints/index'});},
 onOpenTeacherPanel(e){const id=e.currentTarget.dataset.id;const panel=e.currentTarget.dataset.panel||'management';const routes={management:'/pages/admin/teachers/index',data:'/pages/admin/teachers/courses/index',profile:'/pages/admin/teachers/profile/index'};wx.navigateTo({url:routes[panel]+'?teacherId='+encodeURIComponent(id)+'&panel='+encodeURIComponent(panel)+'&dataMode=real'});},
 onOpenDetail(e){const id=e.currentTarget.dataset.id;const row=this.data.rows.find(x=>x.bookingId===id);if(!row)return;this.setData({detail:row,showDetail:true});},
 onDeleteBooking(e){
  const bookingId=(e&&e.currentTarget&&e.currentTarget.dataset.id)||this.data.detail&&this.data.detail.bookingId;
  if(!bookingId)return;
  wx.showModal({title:'删除误创建记录',content:'仅可删除尚未被教师接受、未提交回执且没有课程执行痕迹的误创建记录。正课或权益会按原账目恢复；数据库保留原记录和操作历史，不做物理删除。',confirmText:'确认删除',confirmColor:'#b91c1c',success:async res=>{
   if(!res.confirm)return;
   const result=await callCloud('admin',{action:'deleteMiscreatedBooking',bookingId});
   if(!result.ok)return wx.showModal({title:'未能删除',content:result.message||'该记录不符合误创建删除条件',showCancel:false});
   this.setData({showDetail:false,detail:null});
   wx.showToast({title:'记录已移出业务列表',icon:'success'});
   this.loadData(true);
  }});
 },
 onDeleteStudent(e){
  const studentId=(e&&e.currentTarget&&e.currentTarget.dataset.id)||this.data.studentDetail&&this.data.studentDetail.student&&this.data.studentDetail.student._id;
  if(!studentId)return;
  wx.showModal({title:'删除误创建学员',content:'仅当该学员没有任何预约/课程和课时包关联时允许删除。账号将不能继续登录；数据库保留原记录和操作历史，不做物理删除。',confirmText:'确认删除',confirmColor:'#b91c1c',success:async res=>{
   if(!res.confirm)return;
   const result=await callCloud('admin',{action:'deleteMiscreatedStudent',studentId});
   if(!result.ok)return wx.showModal({title:'未能删除',content:result.message||'该学员仍有关联业务记录',showCancel:false});
   this.setData({showStudentDetail:false,studentDetail:null});
   wx.showToast({title:'学员已移出业务列表',icon:'success'});
   this.loadData(true);
  }});
 },
 onCloseDetail(){this.setData({showDetail:false,detail:null});},
 async onOpenStudent(e){
  const studentId=e.currentTarget.dataset.id;
  try{
   const result=await callCloud('admin',{action:'getStudentPanelData',dataMode:'real',studentId});
   if(!result.ok)return wx.showModal({title:'学员详情读取失败',content:result.message||'请稍后重试',showCancel:false});
   this.setData({studentDetail:result,showStudentDetail:true});
  }catch(error){wx.showModal({title:'学员详情读取失败',content:error.message||'请检查网络和云函数配置',showCancel:false});}
 },
 onCloseStudent(){this.setData({studentDetail:null,showStudentDetail:false});},
 async onExport(){
  if(this.data.exporting)return;this.setData({exporting:true});
  try{
   const result=await callCloud('admin',{action:'exportDataCenterXlsx',dataMode:'real',pageType:this.data.pageType,query:this.data.query});
   if(!result.ok||!result.fileID)throw new Error(result.message||'未生成Excel文件');
   wx.cloud.downloadFile({fileID:result.fileID,success:r=>wx.openDocument({filePath:r.tempFilePath,fileType:'xlsx',showMenu:true,fail:()=>wx.showToast({title:'文件已生成但打开失败',icon:'none'})}),fail:()=>wx.showToast({title:'文件下载失败',icon:'none'}),complete:()=>this.setData({exporting:false})});
  }catch(error){this.setData({exporting:false});wx.showModal({title:'导出失败',content:error.message||'请稍后重试',showCancel:false});}
 },
 noop(){},
 goBack(){wx.navigateBack({delta:1});}
});
