const {callCloud,ensureRole,isRealAdmin}=require('../../../utils/api');
const TAGS=[{label:'全部标签',value:''},{label:'正课',value:'formal'},{label:'试课',value:'trial'},{label:'补偿试课',value:'comp_trial'},{label:'客情补偿',value:'courtesy'},{label:'老师赠课',value:'teacher_gift'},{label:'管理赠课',value:'management_gift'},{label:'旧版赠课',value:'gift'},{label:'其他非正课',value:'other_nonformal'}];
const STATUSES=[{label:'全部状态',value:''},{label:'待老师接课',value:'pending_teacher'},{label:'已确认待上课',value:'confirmed'},{label:'待管理员审核',value:'pending_review'},{label:'待教师修改',value:'revision_required'},{label:'待家长确认',value:'pending_parent_confirm'},{label:'旧版待确认',value:'pending_confirm'},{label:'已完成',value:'completed'},{label:'已冲正',value:'reversed'},{label:'已作废',value:'voided'},{label:'已取消',value:'cancelled'},{label:'爽约',value:'no_show'}];
Page({data:{isRealAdmin:false,dataMode:'real',dataModeLabel:'真实数据模式',nextDataModeLabel:'切换到示例数据',adminInfo:{name:'管理员',adminNo:''},demoSummary:{},todos:{pendingTeachers:0,pendingReview:0,pendingParentConfirm:0,pendingConfirmOver24:0,pendingClosePackages:0},metrics:{totalBookings:0,completedCount:0,pendingCount:0,voidedCount:0,voidedNonFormalCount:0,voidedFormalCount:0,completedFormal:0,completedTrial:0,courtesyCount:0,giftCount:0,teacherGiftCount:0,managementGiftCount:0,otherNonFormalCount:0,noShowCount:0,activePackages:0,conversionRate:0},teachers:[],students:[],teacherNames:['全部老师'],studentNames:['全部学员'],subjectNames:['全部科目'],teacherIdx:0,studentIdx:0,subjectIdx:0,tagOptions:TAGS,tagIdx:0,lessonTag:'',statusOptions:STATUSES,statusIdx:0,status:'',subject:'',startDate:'',endDate:'',wecomInviteText:'',wecomQrUrl:'',exporting:false,compTrialGrantDelta:1,compTrialGranting:false,compTrialGrantRequestId:''},
 onShow(){if(!ensureRole('admin'))return;const admin=isRealAdmin(),mode=getApp().globalData.dataMode==='demo'?'demo':'real';this.setData({isRealAdmin:admin,dataMode:mode,dataModeLabel:mode==='demo'?'示例数据模式':'真实数据模式',nextDataModeLabel:mode==='demo'?'切换到真实数据':'切换到示例数据'});this.loadData();},
 async loadData(){const teacherId=this.data.teacherIdx>0?this.data.teachers[this.data.teacherIdx-1]._id:'',studentId=this.data.studentIdx>0?this.data.students[this.data.studentIdx-1]._id:'';const r=await callCloud('admin',{action:'getDashboard',teacherId,studentId,startDate:this.data.startDate,endDate:this.data.endDate,subject:this.data.subject,lessonTag:this.data.lessonTag,status:this.data.status});if(r.ok)this.setData({adminInfo:r.adminInfo||this.data.adminInfo,demoSummary:r.demoSummary||{},todos:r.todos||this.data.todos,metrics:r.metrics||this.data.metrics,teachers:r.teachers||[],students:r.students||[],teacherNames:['全部老师',...(r.teachers||[]).map(t=>t.name)],studentNames:['全部学员',...(r.students||[]).map(s=>s.name)],subjectNames:['全部科目',...(r.subjects||[])],wecomInviteText:(r.config&&r.config.wecomInviteText)||'',wecomQrUrl:(r.config&&r.config.wecomQrUrl)||''});},
 onTeacherPick(e){this.setData({teacherIdx:Number(e.detail.value)},()=>this.loadData());},onStudentPick(e){this.setData({studentIdx:Number(e.detail.value),compTrialGrantRequestId:''},()=>this.loadData());},
 onCompTrialGrantDeltaInput(e){this.setData({compTrialGrantDelta:e.detail.value,compTrialGrantRequestId:''});},
 async onGrantCompTrialQuota(){
  if(this.data.compTrialGranting)return;
  const index=Number(this.data.studentIdx||0),student=index>0?this.data.students[index-1]:null;
  if(!student||!student._id)return wx.showToast({title:'请先选择学员',icon:'none'});
  const delta=Number(this.data.compTrialGrantDelta);
  if(!Number.isInteger(delta)||delta<1||delta>6)return wx.showToast({title:'每次发放须为1至6次整数',icon:'none'});
  const requestId=this.data.compTrialGrantRequestId||('comptrial_'+Date.now()+'_'+Math.random().toString(36).slice(2,10));
  this.setData({compTrialGranting:true,compTrialGrantRequestId:requestId});
  const result=await callCloud('admin',{action:'adjustCompTrialQuota',studentId:student._id,delta,requestId});
  this.setData({compTrialGranting:false});
  if(result.ok){wx.showToast({title:result.message||'补偿试课额度已发放',icon:'success'});this.setData({compTrialGrantRequestId:''});this.loadData();}
 },onSubjectPick(e){const i=Number(e.detail.value);this.setData({subjectIdx:i,subject:i?this.data.subjectNames[i]:''},()=>this.loadData());},onTagPick(e){const i=Number(e.detail.value);this.setData({tagIdx:i,lessonTag:TAGS[i].value},()=>this.loadData());},onStatusPick(e){const i=Number(e.detail.value);this.setData({statusIdx:i,status:STATUSES[i].value},()=>this.loadData());},
 onDatePreset(e){const mode=e.currentTarget.dataset.mode,d=new Date(),pad=n=>n<10?"0"+n:n,fmt=x=>x.getFullYear()+"-"+pad(x.getMonth()+1)+"-"+pad(x.getDate());let start=fmt(d),end=start;if(mode==="week"){const s=new Date(d),day=(d.getDay()+6)%7;s.setDate(d.getDate()-day);const t=new Date(s);t.setDate(s.getDate()+6);start=fmt(s);end=fmt(t);}if(mode==="month"){start=d.getFullYear()+"-"+pad(d.getMonth()+1)+"-01";end=fmt(new Date(d.getFullYear(),d.getMonth()+1,0));}this.setData({startDate:start,endDate:end},()=>this.loadData());},
 onDateChange(e){this.setData({[e.currentTarget.dataset.field]:e.detail.value},()=>this.loadData());},onConfigInput(e){this.setData({[e.currentTarget.dataset.field]:e.detail.value});},
 async onSaveConfig(){const r=await callCloud('admin',{action:'updateConfig',wecomInviteText:this.data.wecomInviteText,wecomQrUrl:this.data.wecomQrUrl});if(r.ok)wx.showToast({title:'企微配置已更新',icon:'success'});},
 async onExportXlsx(){
  if(this.data.exporting)return;
  const teacherId=this.data.teacherIdx>0?this.data.teachers[this.data.teacherIdx-1]._id:'',studentId=this.data.studentIdx>0?this.data.students[this.data.studentIdx-1]._id:'';
  this.setData({exporting:true});
  try{
   const result=await callCloud('admin',{action:'exportXlsx',teacherId,studentId,startDate:this.data.startDate,endDate:this.data.endDate,subject:this.data.subject,lessonTag:this.data.lessonTag,status:this.data.status});
   if(!result.ok||!result.fileID)throw new Error(result.message||'服务器未返回Excel文件');
   wx.cloud.downloadFile({fileID:result.fileID,success:download=>{
    wx.openDocument({filePath:download.tempFilePath,fileType:'xlsx',showMenu:true,success:()=>wx.showToast({title:`已生成${result.count}条记录`,icon:'success'}),fail:()=>wx.showModal({title:'打开失败',content:'Excel文件已生成，可在微信文件中重新打开。',showCancel:false})});
   },fail:()=>wx.showModal({title:'下载失败',content:'Excel文件已生成，但下载失败，请稍后重试。',showCancel:false}),complete:()=>this.setData({exporting:false})});
  }catch(error){this.setData({exporting:false});wx.showModal({title:'导出失败',content:error.message||'请稍后重试。',showCancel:false});}
 },
 onResetFilters(){this.setData({teacherIdx:0,studentIdx:0,subjectIdx:0,subject:'',tagIdx:0,lessonTag:'',statusIdx:0,status:'',startDate:'',endDate:''},()=>this.loadData());},
 onSwitchDataMode(){if(!this.data.isRealAdmin)return wx.showToast({title:'仅真实管理员可切换数据模式',icon:'none'});const next=this.data.dataMode==='demo'?'real':'demo';wx.showModal({title:'切换数据模式',content:next==='demo'?'即将切换到示例数据模式。后续管理页面、统计和导出将只读取示例数据；当前教师/学员预览对象会清空。':'即将切换到真实数据模式。后续管理页面、统计和导出将只读取真实数据；当前教师/学员预览对象会清空。',confirmText:'确认切换',success:res=>{if(res.confirm)getApp().switchDataMode(next);}});},
 goNav(e){wx.reLaunch({url:e.currentTarget.dataset.url});},onSwitchRole(e){const role=e.currentTarget.dataset.role,app=getApp();if(role==='teacher'){if(!this.data.teacherIdx)return wx.showToast({title:'请先选择教师',icon:'none'});app.globalData.previewTeacherId=this.data.teachers[this.data.teacherIdx-1]._id;}if(role==='student'){if(!this.data.studentIdx)return wx.showToast({title:'请先选择学员',icon:'none'});app.globalData.previewStudentId=this.data.students[this.data.studentIdx-1]._id;}app.switchViewRole(role);}
});
