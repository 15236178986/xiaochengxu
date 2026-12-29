const { getParentDeadlineMs, isParentConfirmAvailable } = require('../../../utils/parentDeadline');
const {callCloud,ensureRole,isRealAdmin,formatDateTime,STATUS_MAP,TYPE_MAP}=require('../../../utils/api');
const {getBookingPresentation}=require('../../../utils/bookingPresentation');
const {filterBookings}=require('../../../utils/bookingFilters');
Page({
  data:{isRealAdmin:false,isDemoPreview:false,canWriteStudentActions:true,bookings:[],rawBookings:[],filteredBookings:[],searchKeyword:'',activeFilter:'all',statusMap:STATUS_MAP,typeMap:TYPE_MAP,complaintProblemTypes:['课堂质量','老师沟通','预约履约','回执内容','其他'],showComplaintModal:false,complaintBookingId:'',complaintBookingTitle:'',complaintProblemType:'课堂质量',complaintDescription:'',complaintSubmitting:false},
  onShow(){if(!ensureRole('student'))return;const adminPreview=isRealAdmin();const app=getApp();const isDemoPreview=adminPreview&&app.globalData.dataMode==='demo';this.setData({isRealAdmin:adminPreview,isDemoPreview,canWriteStudentActions:!adminPreview||isDemoPreview});this.loadData();this.startRefreshTimer();},
  onHide(){this.stopRefreshTimer();},
  onUnload(){this.stopRefreshTimer();},
  startRefreshTimer(){this.stopRefreshTimer();this._refreshTimer=setInterval(()=>this.refreshPresentation(),60000);},
  stopRefreshTimer(){if(this._refreshTimer){clearInterval(this._refreshTimer);this._refreshTimer=null;}},
  refreshPresentation(){
    const now=Date.now();
    const rows=(this.data.rawBookings||[]).map(b=>{
      const view=getBookingPresentation(b,now),due=getParentDeadlineMs(b),ms=due===null?NaN:due-now;
      return {...b,...view,canConfirm:isParentConfirmAvailable(b,now),displayTime:formatDateTime(b.scheduledAt),
        parentRemainingText:due===null?view.parentRemainingText:(ms<=0?'已超时，等待系统自动消课':`剩余${Math.floor(ms/3600000)}小时${Math.floor(ms%3600000/60000)}分`)};
    });
    const priority={confirmed:0,awaiting_receipt:1,pending_review:2,pending_parent_confirm:3,pending_confirm:3,pending_teacher:4};
    rows.sort((a,b)=>(priority[a.status]??8)-(priority[b.status]??8)||String(b.createdAt||'').localeCompare(String(a.createdAt||'')));
    this.setData({bookings:rows},()=>this.applyFilters());
  },
  applyFilters(){const filtered=filterBookings(this.data.bookings,this.data.activeFilter,this.data.searchKeyword,this.data.typeMap);this.setData({filteredBookings:filtered});},
  onSearchInput(e){this.setData({searchKeyword:e.detail.value||''},()=>this.applyFilters());},
  onSelectFilter(e){this.setData({activeFilter:e.currentTarget.dataset.filter||'all'},()=>this.applyFilters());},
  onClearSearch(){this.setData({searchKeyword:''},()=>this.applyFilters());},
  async loadData(){
    let res;
    try{res=await callCloud('student',{action:'listMyBookings'});}
    catch(error){wx.showModal({title:'预约记录读取失败',content:error.message||'请检查网络后重试',showCancel:false});return;}
    if(!res.ok){wx.showToast({title:res.message||'预约记录读取失败',icon:'none'});return;}
    let complaintRows=[];
    try{
      const complaintResult=await callCloud('student',{action:'listMyComplaints'});
      if(complaintResult.ok)complaintRows=complaintResult.complaints||[];
    }catch(_){complaintRows=[];}
    const byBooking=new Map();
    complaintRows.forEach(row=>{const list=byBooking.get(row.bookingId)||[];list.push(row);byBooking.set(row.bookingId,list);});
    const bookings=(res.bookings||[]).map(row=>({...row,complaintRecords:byBooking.get(row._id)||[]}));
    this.setData({rawBookings:bookings},()=>this.refreshPresentation());
  },
  onConfirm(e){const id=e.currentTarget.dataset.id,booking=this.data.bookings.find(x=>x._id===id);if(!isParentConfirmAvailable(booking,Date.now())){wx.showToast({title:'确认期限已过或当前状态不可确认',icon:'none'});this.loadData();return;}wx.showModal({title:'确认消课',content:'确认本节课程已完成，且课堂记录和回放资料无误？',success:async m=>{if(!m.confirm)return;const latest=this.data.bookings.find(x=>x._id===id);if(!isParentConfirmAvailable(latest,Date.now())){wx.showToast({title:'确认期限已过，等待系统自动消课',icon:'none'});this.loadData();return;}const r=await callCloud('student',{action:'confirmLesson',bookingId:id});if(r.ok){wx.showToast({title:'已确认消课',icon:'success'});this.loadData();}}});},
  onCancel(e){const id=e.currentTarget.dataset.id;wx.showModal({title:'取消预约',content:'距开课2小时以上可退回正课课时；不足2小时将按爽约规则处理。',success:async m=>{if(!m.confirm)return;const r=await callCloud('student',{action:'cancelBooking',bookingId:id});if(r.ok){wx.showToast({title:r.noShow?'已按爽约规则处理':'已取消预约',icon:'none'});this.loadData();}}});},
  async onOpenReplay(e){
    const bookingId=e.currentTarget.dataset.id;
    const booking=(this.data.bookings||[]).find(row=>row._id===bookingId);
    if(!booking)return wx.showToast({title:'预约记录不存在',icon:'none'});
    const res=await callCloud('student',{action:'getReplayAccess',bookingId});
    if(!res.ok)return wx.showToast({title:res.message||'暂时无法获取回放',icon:'none'});
    const code=booking.lessonLog&&booking.lessonLog.replayCode;
    const payload=String(res.url||'')+(code?' 提取码:'+code:'');
    wx.setClipboardData({data:payload,success:()=>{
      if(res.warning)wx.showModal({title:'外部回放链接',content:res.warning,showCancel:false});
      else wx.showToast({title:'临时回放链接已复制',icon:'success'});
    }});
  },
  onOpenComplaint(e){
    const bookingId=e.currentTarget.dataset.id;
    const booking=(this.data.bookings||[]).find(row=>row._id===bookingId);
    if(!booking)return wx.showToast({title:'约课记录不存在',icon:'none'});
    this.setData({showComplaintModal:true,complaintBookingId:bookingId,complaintBookingTitle:(booking.teacherName||'老师')+' · '+(booking.subject||'课程'),complaintProblemType:'课堂质量',complaintDescription:''});
  },
  onComplaintTypeChange(e){const index=Number(e.detail.value||0);this.setData({complaintProblemType:this.data.complaintProblemTypes[index]||'其他'});},
  onComplaintDescriptionInput(e){this.setData({complaintDescription:e.detail.value||''});},
  onCloseComplaint(){if(this.data.complaintSubmitting)return;this.setData({showComplaintModal:false,complaintBookingId:'',complaintDescription:''});},
  async onSubmitComplaint(){
    if(this.data.complaintSubmitting)return;
    const description=String(this.data.complaintDescription||'').trim();
    if(!this.data.complaintBookingId)return wx.showToast({title:'缺少约课记录',icon:'none'});
    if(!description)return wx.showToast({title:'请填写具体问题',icon:'none'});
    this.setData({complaintSubmitting:true});
    try{
      const result=await callCloud('student',{action:'createComplaint',bookingId:this.data.complaintBookingId,problemType:this.data.complaintProblemType,description});
      if(!result.ok)throw new Error(result.message||'投诉提交失败');
      this.setData({showComplaintModal:false,complaintBookingId:'',complaintDescription:'',complaintSubmitting:false});
      wx.showToast({title:'投诉已提交',icon:'success'});
      this.loadData();
    }catch(error){
      this.setData({complaintSubmitting:false});
      wx.showModal({title:'提交失败',content:error.message||'请稍后重试',showCancel:false});
    }
  },
  onCopyApology(e){wx.setClipboardData({data:e.currentTarget.dataset.text||''});},
  goNav(e){wx.reLaunch({url:e.currentTarget.dataset.url});},
  noop(){},
  onBackToAdmin(){getApp().switchViewRole('admin');}
});
