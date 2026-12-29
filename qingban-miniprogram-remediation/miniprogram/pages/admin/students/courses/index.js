const {callCloud,ensureRole}=require('../../../../utils/api');
Page({
 data:{studentId:'',detail:null,loading:false,teacherNames:[],teacherIndex:0,subject:'数学',lessons:'1',addLessons:'1',busy:false},
 onLoad(options){this.setData({studentId:options.studentId||''});},
 onShow(){if(!ensureRole('admin'))return;this.load();},
 async load(){
  if(!this.data.studentId)return;
  this.setData({loading:true});
  try{
   const result=await callCloud('admin',{action:'getStudentPanelData',studentId:this.data.studentId});
   if(!result.ok)throw new Error(result.message||'学员详情读取失败');
   const teacherNames=(result.availableTeachers||[]).map(row=>row.name+'（'+row.subjects.join('、')+'）');
   this.setData({detail:result,teacherNames});
  }catch(error){wx.showModal({title:'详情读取失败',content:error.message||'请稍后重试',showCancel:false});}
  this.setData({loading:false});
 },
 onTeacherChange(e){this.setData({teacherIndex:Number(e.detail.value)||0});},
 onSubjectInput(e){this.setData({subject:e.detail.value||''});},
 onLessonsInput(e){this.setData({lessons:e.detail.value||''});},
 onAddLessonsInput(e){this.setData({addLessons:e.detail.value||''});},
 async onCreatePackage(){
  if(this.data.busy)return;
  const teacher=(this.data.detail.availableTeachers||[])[this.data.teacherIndex];
  const qty=Number(this.data.lessons),subject=String(this.data.subject||'').trim();
  if(!teacher)return wx.showToast({title:'请选择授课老师',icon:'none'});
  if(!subject)return wx.showToast({title:'请填写科目',icon:'none'});
  if(!Number.isInteger(qty)||qty<1||qty>200)return wx.showToast({title:'课时数须为1至200的整数',icon:'none'});
  wx.showModal({title:'新建正课课时包',content:'确认给'+teacher.name+'的'+subject+'课程分配'+qty+'节正课？若已有进行中的同科目课时包，系统会拒绝重复新建并要求追加录。',success:async modal=>{
   if(!modal.confirm)return;
   this.setData({busy:true});
   try{
    const result=await callCloud('admin',{action:'assignOrRenewPackage',studentId:this.data.studentId,teacherId:teacher._id,subject,lessons:qty});
    if(!result.ok)throw new Error(result.message||'课时包分配失败');
    wx.showToast({title:result.message||'已分配',icon:'success'});await this.load();
   }catch(error){wx.showModal({title:'分配失败',content:error.message||'请稍后重试',showCancel:false});}
   this.setData({busy:false});
  }});
 },
 async onRenewPackage(e){
  if(this.data.busy)return;
  const packageId=e.currentTarget.dataset.id,qty=Number(this.data.addLessons);
  if(!packageId)return;
  if(!Number.isInteger(qty)||qty<1||qty>200)return wx.showToast({title:'追加课时须为1至200的整数',icon:'none'});
  wx.showModal({title:'追加正课课时',content:'确认向当前课时包追加'+qty+'节？总课时与剩余课时将同步增加，并记录追加历史。',success:async modal=>{
   if(!modal.confirm)return;
   this.setData({busy:true});
   try{
    const result=await callCloud('admin',{action:'assignOrRenewPackage',packageId,lessons:qty});
    if(!result.ok)throw new Error(result.message||'追加课时失败');
    wx.showToast({title:result.message||'追加成功',icon:'success'});await this.load();
   }catch(error){wx.showModal({title:'追加失败',content:error.message||'请稍后重试',showCancel:false});}
   this.setData({busy:false});
  }});
 },
 goBack(){wx.navigateBack({delta:1});}
});
