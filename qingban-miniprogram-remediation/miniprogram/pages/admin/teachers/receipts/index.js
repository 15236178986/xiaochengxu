const {callCloud,ensureRole}=require('../../../../utils/api');
Page({
 data:{teacherId:'',detail:null,loading:false,filter:'all',rows:[],dataMode:'real'},
 onLoad(options){this.setData({teacherId:options.teacherId||'',dataMode:options.dataMode||'real'});},
 onShow(){if(!ensureRole('admin'))return;this.load();},
 async load(){
  if(!this.data.teacherId)return;
  this.setData({loading:true});
  try{const result=await callCloud('admin',{action:'getTeacherReceiptManagementData',dataMode:this.data.dataMode,teacherId:this.data.teacherId});if(!result.ok)throw new Error(result.message||'教师回执读取失败');this.setData({detail:result,rows:result.rows||[]});}
  catch(error){wx.showModal({title:'回执读取失败',content:error.message||'请稍后重试',showCancel:false});}
  this.setData({loading:false});
 },
 onFilter(e){const filter=e.currentTarget.dataset.filter||'all';const all=this.data.detail&&this.data.detail.rows||[];this.setData({filter,rows:filter==='all'?all:all.filter(row=>filter==='pending'?['pending_review','revision_required'].includes(row.status):row.status==='completed')});},
 onOpenBooking(e){const id=e.currentTarget.dataset.id;if(id)wx.navigateTo({url:'/pages/admin/bookings/index?bookingId='+encodeURIComponent(id)+'&dataMode='+this.data.dataMode});},
 goBack(){wx.navigateBack({delta:1});}
});
