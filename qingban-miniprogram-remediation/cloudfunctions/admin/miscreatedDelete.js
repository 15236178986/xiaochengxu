const demoData=require('./demoData');
const INITIAL_BOOKING_ACTIONS=new Set([
  'student_book_formal','student_book_trial','student_book_comp_trial','student_book_management_gift'
]);
function assertMode(mode){if(mode!=='real'&&mode!=='demo')throw new Error('invalid data mode: expected real or demo');}
function assertBelongs(row,mode,label){if(!row||!demoData.belongsToMode(row,mode))throw new Error(label+'不属于当前数据模式，已拒绝删除');}
function assertMiscreatedStudentDeletable({student,bookings=[],packages=[],mode='real'}={}){
  assertMode(mode);
  if(!student||student.role!=='student')throw new Error('学员不存在或账号类型不正确');
  assertBelongs(student,mode,'学员');
  if(student.status==='deleted')throw new Error('该学员已经删除');
  if(bookings.length||packages.length)throw new Error('该学员已有预约/课程或课时包关联，不能删除；请先按对应业务流程处理');
  return true;
}
function assertMiscreatedBookingDeletable({booking,student,teacher,teacherOwner,pkg=null,versions=[],mode='real'}={}){
  assertMode(mode);
  if(!booking||!booking._id)throw new Error('预约/课程记录不存在');
  assertBelongs(booking,mode,'预约/课程记录');
  if(!student||student._id!==booking.studentId||student.role!=='student'||student.status==='deleted')throw new Error('预约关联学员不匹配或已删除');
  assertBelongs(student,mode,'关联学员');
  if(!teacher||teacher._id!==booking.teacherId||!teacher.userId)throw new Error('预约关联教师不匹配');
  assertBelongs(teacher,mode,'关联教师');
  if(!teacherOwner||teacherOwner._id!==teacher.userId||teacherOwner.role!=='teacher'||teacherOwner.teacherId!==teacher._id)throw new Error('教师账号关联不匹配');
  assertBelongs(teacherOwner,mode,'教师账号');
  if(booking.packageId){
    if(!pkg||pkg._id!==booking.packageId||pkg.studentId!==booking.studentId||pkg.teacherId!==booking.teacherId)throw new Error('关联课时包不存在或归属不匹配');
    assertBelongs(pkg,mode,'关联课时包');
  }else if(booking.type==='formal')throw new Error('正课预约缺少课时包，拒绝删除');
  if(booking.status==='deleted')throw new Error('该预约/课程记录已经删除');
  if((Array.isArray(versions)&&versions.length)||booking.lessonLog||Number(booking.lessonLogVersion||0)>0||
     booking.submittedAt||booking.acceptedAt||booking.confirmedAt||booking.completedAt||booking.consumedAt||
     booking.reviewedAt||booking.parentConfirmedAt)throw new Error('该记录已有接单、回执或课程执行痕迹，不能作为误创建记录删除');
  const history=Array.isArray(booking.operationHistory)?booking.operationHistory:[];
  if(booking.status==='cancelled'){
    if(history.some(entry=>!entry||(!INITIAL_BOOKING_ACTIONS.has(entry.action)&&entry.action!=='student_cancel')))throw new Error('该已取消预约仍有其他操作记录，不能作为误创建记录删除');
    return {restoreEntitlement:'none'};
  }
  if(booking.status!=='pending_teacher')throw new Error('仅允许删除尚未被教师接受的误创建预约记录');
  if(history.length>1||(history.length===1&&!INITIAL_BOOKING_ACTIONS.has(history[0].action))) {
    throw new Error('该预约已有后续操作记录，不能作为误创建记录删除');
  }
  if(booking.type==='formal'){
    if(!pkg||pkg.status!=='active'||Number(pkg.pendingLessons||0)<1)throw new Error('正课课时包账目无法安全恢复，已拒绝删除');
    return {restoreEntitlement:'formal'};
  }
  if(booking.type==='trial'){
    if(Number(student.trialUsedCount||0)<1)throw new Error('试课已用次数账目不匹配，已拒绝删除');
    return {restoreEntitlement:'trial'};
  }
  if(booking.type==='comp_trial')return {restoreEntitlement:'comp_trial'};
  if(booking.type==='management_gift')return {restoreEntitlement:'management_gift'};
  throw new Error('该预约类型没有已核实的安全退回流程，已拒绝删除');
}
module.exports={assertMiscreatedStudentDeletable,assertMiscreatedBookingDeletable};
