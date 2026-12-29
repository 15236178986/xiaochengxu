const {callCloud,ensureRole,isRealAdmin,canWriteTeacherActions,formatDateTime,STATUS_MAP,TYPE_MAP}=require('../../../utils/api');
const EMPTY_FORM={dateDuration:'',knowledgePoints:'',performanceTags:[],performanceNote:'',weakPoints:'',homework:'',nextPlan:'',replayLink:'',replayCode:''};
const PERF_TAGS=['积极主动','专注认真','需要提醒','掌握较好','进步明显','基础薄弱'];
const makePerfTagItems=selected=>PERF_TAGS.map(label=>({label,selected:(selected||[]).includes(label)}));
Page({data:{isRealAdmin:false,isDemoPreview:false,canWriteTeacherActions:false,bookings:[],students:[],studentNames:[],studentIdx:0,statusMap:STATUS_MAP,typeMap:TYPE_MAP,perfTagItems:makePerfTagItems([]),activeBookingId:'',logMode:'normal',courtesyRequestId:'',submittingLog:false,rejectBookingId:'',rejectReason:'',courtesyStudentId:'',courtesyStudentName:'',courtesySubject:'数学',courtesyHours:1,courseDate:'',lessonType:'teacher_gift',lessonTypeIndex:0,lessonTypeOptions:[{label:'老师赠课（额度内）',value:'teacher_gift'}],form:{...EMPTY_FORM}},
  onShow(){if(!ensureRole('teacher'))return;const adminPreview=isRealAdmin();const app=getApp();const isDemoPreview=adminPreview&&app.globalData.dataMode==='demo';this.setData({isRealAdmin:adminPreview,isDemoPreview,canWriteTeacherActions:canWriteTeacherActions()});this.loadData();},
  async loadData(){const [b,s]=await Promise.all([callCloud('teacher',{action:'listBookings'}),callCloud('teacher',{action:'listStudents'})]);if(b.ok)this.setData({bookings:(b.bookings||[]).map(x=>({...x,displayTime:formatDateTime(x.scheduledAt)}))});if(s.ok)this.setData({students:s.students||[],studentNames:(s.students||[]).map(x=>x.name)});},
  async onAccept(e){if(!this.data.canWriteTeacherActions)return;const r=await callCloud('teacher',{action:'respondBooking',bookingId:e.currentTarget.dataset.id,decision:'accept',meetingNote:'腾讯会议号将在课前15分钟同步'});if(r.ok)this.loadData();},
  onOpenReject(e){if(!this.data.canWriteTeacherActions)return;this.setData({rejectBookingId:e.currentTarget.dataset.id,rejectReason:''});},
  onRejectReasonInput(e){this.setData({rejectReason:e.detail.value});},
  onCloseReject(){this.setData({rejectBookingId:'',rejectReason:''});},
  async onSubmitReject(){
    if(!this.data.canWriteTeacherActions)return;
    const reason=String(this.data.rejectReason||'').trim();
    if(!reason)return wx.showToast({title:'请填写拒绝原因，便于学员了解和重新安排',icon:'none'});
    const r=await callCloud('teacher',{action:'respondBooking',bookingId:this.data.rejectBookingId,decision:'reject',rejectionReason:reason});
    if(r.ok){this.setData({rejectBookingId:'',rejectReason:''});wx.showToast({title:'已拒绝预约，相关预约权益已退回',icon:'success'});this.loadData();}
  },
  onOpenLog(e){if(!this.data.canWriteTeacherActions)return;if(this.data.submittingLog)return wx.showToast({title:'正在提交，请稍候',icon:'none'});const id=e.currentTarget.dataset.id,b=this.data.bookings.find(x=>x._id===id);if(!b||!['confirmed','revision_required'].includes(b.status)){wx.showToast({title:'当前状态不可提交或修改回执',icon:'none'});return;}const dateDuration=(b.lessonLog&&b.lessonLog.dateDuration)||(b.displayTime+' · '+Number(b.durationHours||1)+'小时');this.setData({activeBookingId:id,logMode:'normal',form:{...EMPTY_FORM,...(b.lessonLog||{}),dateDuration},perfTagItems:makePerfTagItems((b.lessonLog&&b.lessonLog.performanceTags)||[])});},
  onOpenCourtesy(){if(!this.data.canWriteTeacherActions)return;if(this.data.submittingLog)return wx.showToast({title:'正在提交，请稍候',icon:'none'});if(!this.data.students.length){wx.showToast({title:'暂无可选学员',icon:'none'});return;}const d=new Date(),pad=n=>n<10?'0'+n:n,courseDate=d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());this.setData({activeBookingId:'COURTESY',logMode:'courtesy',courtesyRequestId:'tg_'+Date.now()+'_'+Math.random().toString(36).slice(2,10),submittingLog:false,courtesyStudentId:'',courtesyStudentName:'',studentIdx:0,lessonType:'teacher_gift',lessonTypeIndex:0,courseDate,form:{...EMPTY_FORM,dateDuration:courseDate+' · '+Number(this.data.courtesyHours||1)+'小时'},perfTagItems:makePerfTagItems([])});},
  onChooseStudent(e){const i=Number(e.detail.value),s=this.data.students[i];if(s)this.setData({studentIdx:i,courtesyStudentId:s._id,courtesyStudentName:s.name});},
  onLessonTypePick(e){const i=Number(e.detail.value),x=this.data.lessonTypeOptions[i];if(x)this.setData({lessonType:x.value,lessonTypeIndex:i});},
  onCourseDate(e){const value=e.detail.value||'';this.setData({courseDate:value,'form.dateDuration':value+' · '+Number(this.data.courtesyHours||1)+'小时'});},
  onCloseLog(){if(this.data.submittingLog)return wx.showToast({title:'正在提交，请稍候',icon:'none'});this.setData({activeBookingId:''});},
  onToggleTag(e){const tag=e.currentTarget.dataset.tag,cur=[...this.data.form.performanceTags],i=cur.indexOf(tag);if(i>=0)cur.splice(i,1);else cur.push(tag);this.setData({'form.performanceTags':cur,perfTagItems:makePerfTagItems(cur)});},
  onFormInput(e){this.setData({[`form.${e.currentTarget.dataset.field}`]:e.detail.value});},
  onCourtesyInput(e){const field=e.currentTarget.dataset.field,value=e.detail.value;this.setData({[field]:value,...(field==='courtesyHours'?{'form.dateDuration':this.data.courseDate+' · '+Number(value||1)+'小时'}:{})});},
  async onSubmitLog(){
    if(!this.data.canWriteTeacherActions)return;
    if(this.data.submittingLog)return;
    const form=this.data.form||{};
    const missing=[];
    for(const [field,label] of [['dateDuration','上课日期与时长'],['knowledgePoints','本节知识点'],['performanceNote','课堂反馈'],['weakPoints','学生薄弱点'],['homework','课后作业'],['nextPlan','下次教学计划'],['replayLink','回放链接']])if(!String(form[field]||'').trim())missing.push(label);
    if(!Array.isArray(form.performanceTags)||!form.performanceTags.length)missing.push('课堂表现标签');
    if(missing.length)return wx.showToast({title:'请填写必填项：'+missing.slice(0,2).join('、')+(missing.length>2?'等':'') ,icon:'none'});

    if(this.data.logMode==='courtesy'){
      if(!this.data.courtesyStudentId)return wx.showToast({title:'请先选择真实学员',icon:'none'});
      if(!this.data.courtesyRequestId)this.setData({courtesyRequestId:'tg_'+Date.now()+'_'+Math.random().toString(36).slice(2,10)});
      this.setData({submittingLog:true});
      try{
        const r=await callCloud('teacher',{action:'createCourtesyLesson',requestId:this.data.courtesyRequestId,studentId:this.data.courtesyStudentId,subject:this.data.courtesySubject,lessonType:this.data.lessonType,scheduledAt:this.data.courseDate,durationHours:Number(this.data.courtesyHours||1),lessonLog:this.data.form});
        if(r.ok){wx.showToast({title:'回执已提交审核',icon:'success'});this.setData({activeBookingId:'',courtesyRequestId:''});this.loadData();}
        else wx.showToast({title:r.message||'提交失败，请重试',icon:'none'});
      }catch(error){wx.showToast({title:error.message||'提交失败，请重试',icon:'none'});}
      finally{this.setData({submittingLog:false});}
      return;
    }
    const booking=this.data.bookings.find(x=>x._id===this.data.activeBookingId);
    if(!booking||!['confirmed','revision_required'].includes(booking.status)){wx.showToast({title:'当前状态不可提交或修改回执',icon:'none'});return;}
    this.setData({submittingLog:true});
    try{
      const r=await callCloud('teacher',{action:'submitLessonLog',bookingId:this.data.activeBookingId,lessonLog:this.data.form});
      if(r.ok){wx.showToast({title:'回执已提交审核',icon:'success'});this.setData({activeBookingId:''});this.loadData();}
      else wx.showToast({title:r.message||'提交失败，请重试',icon:'none'});
    }catch(error){wx.showToast({title:error.message||'提交失败，请重试',icon:'none'});}
    finally{this.setData({submittingLog:false});}
  },
  goNav(e){wx.reLaunch({url:e.currentTarget.dataset.url});},onBackToAdmin(){getApp().switchViewRole('admin');}
});
