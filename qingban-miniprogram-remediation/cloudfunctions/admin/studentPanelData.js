const { isCourseRecord } = require('./dataCenter');
const { getRecordedLessonCompletedAt } = require('./replayAccess');
const TRIAL_TAGS=new Set(['trial','comp_trial']);
const GIFT_TAGS=new Set(['teacher_gift','management_gift','gift']);
const COMPENSATION_TAGS=new Set(['courtesy','comp_trial','compensation']);
function buildStudentPanelData({student,bookings=[],packages=[],teachers=[],teacherUsers=[],lessonLogVersions=[],complaints=[],now}={}) {
  if(!student||!student._id)throw new Error('学员不存在');
  const studentBookings=bookings.filter(row=>row&&row.studentId===student._id);
  const studentPackages=packages.filter(row=>row&&row.studentId===student._id&&row.status!=='deleted');
  const versionsByBooking=new Map();
  for(const version of lessonLogVersions){
    if(!version||!version.bookingId)continue;
    const list=versionsByBooking.get(version.bookingId)||[];
    list.push(version);
    versionsByBooking.set(version.bookingId,list);
  }
  const decorate=booking=>{
    const versions=(versionsByBooking.get(booking._id)||[]).slice().sort((a,b)=>Number(a.version||0)-Number(b.version||0));
    return {
      bookingId:booking._id,
      studentId:booking.studentId,
      teacherId:booking.teacherId,
      teacherName:booking.teacherName||'',
      subject:booking.subject||'',
      type:booking.type||'',
      lessonTag:booking.lessonTag||booking.type||'',
      status:booking.status||'',
      scheduledAt:booking.scheduledAt||'',
      createdAt:booking.createdAt||'',
      completedAt:getRecordedLessonCompletedAt(booking),
      packageId:booking.packageId||'',
      lessonLog:booking.lessonLog||null,
      operationHistory:Array.isArray(booking.operationHistory)?booking.operationHistory:[],
      lessonLogVersions:versions,
      isCourse:isCourseRecord(booking,now)
    };
  };
  const bookingRecords=studentBookings.map(decorate);
  const tags=bookingRecords.map(row=>row.lessonTag);
  const favoriteTeacherIds=Array.isArray(student.favoriteTeacherIds)?student.favoriteTeacherIds:[];
  const selectedTeacherIds=Array.isArray(student.selectedTeacherIds)?student.selectedTeacherIds.slice():[];
  if(student.selectedTeacherId&&!selectedTeacherIds.includes(student.selectedTeacherId))selectedTeacherIds.push(student.selectedTeacherId);
  const teacherIds=Array.from(new Set([...favoriteTeacherIds,...selectedTeacherIds]));
  const teachersById=new Map((Array.isArray(teachers)?teachers:[]).filter(Boolean).map(row=>[row._id,row]));
  const ownersById=new Map((Array.isArray(teacherUsers)?teacherUsers:[]).filter(Boolean).map(row=>[row._id,row]));
  const availableTeachers=(Array.isArray(teachers)?teachers:[]).filter(teacher=>{
    const owner=teacher&&ownersById.get(teacher.userId);
    return Boolean(teacher&&owner&&owner.role==='teacher'&&owner.teacherId===teacher._id&&teacher.status!=='deleted');
  }).map(teacher=>({_id:teacher._id,name:teacher.name||'',subjects:Array.isArray(teacher.subjects)?teacher.subjects:[],status:teacher.status||'active'}));
  const teacherRelations=teacherIds.map(teacherId=>{
    const teacher=teachersById.get(teacherId);
    const owner=teacher&&ownersById.get(teacher.userId);
    const valid=Boolean(teacher&&owner&&owner.role==='teacher'&&owner.teacherId===teacherId);
    return {teacherId,name:valid?teacher.name||'':'',status:valid?teacher.status||'':'missing',subjects:valid&&Array.isArray(teacher.subjects)?teacher.subjects:[],isFavorite:favoriteTeacherIds.includes(teacherId),isSelected:selectedTeacherIds.includes(teacherId)};
  });
  const legacyComplaints=Array.isArray(student.complaintRecords)?student.complaintRecords:
    (Array.isArray(student.complaints)?student.complaints:(Array.isArray(student.complaintHistory)?student.complaintHistory:[]));
  const complaintRecords=[...legacyComplaints,...(Array.isArray(complaints)?complaints.filter(row=>row&&row.studentId===student._id):[])];
  const pendingComplaintCount=complaintRecords.filter(row=>!['resolved','closed','rejected'].includes(row.status)).length;
  const pendingConfirmCount=bookingRecords.filter(row=>['pending_parent_confirm','pending_confirm'].includes(row.status)).length;
  const accountOperationHistory = [
    ['operationHistory',student.operationHistory],
    ['trialQuotaHistory',student.trialQuotaHistory],
    ['compTrialQuotaHistory',student.compTrialQuotaHistory],
    ['managementGiftHistory',student.managementGiftHistory]
  ].flatMap(([sourceField,history])=>(Array.isArray(history)?history:[]).map((entry,index)=>({...entry,sourceField,index})));
  const sum=field=>studentPackages.reduce((n,p)=>n+Math.max(0,Number(p[field]||0)),0);
  return {
    accountOperationHistory,
    student:{
      _id:student._id,name:student.name||'',grade:student.grade||'',
      phone:student.phone||'',school:student.school||'',avatarUrl:student.avatarUrl||'',
      status:student.status||'active',
      validUntil:student.validUntil||'',
      accountAccessHistory:Array.isArray(student.accountAccessHistory)?student.accountAccessHistory:[],
      favoriteTeacherIds,
      selectedTeacherIds,
      selectedTeacherId:student.selectedTeacherId||''
    },
    stats:{
      bookingCount:bookingRecords.length,
      courseCount:bookingRecords.filter(row=>row.isCourse).length,
      trialCount:tags.filter(tag=>TRIAL_TAGS.has(tag)).length,
      giftCount:tags.filter(tag=>GIFT_TAGS.has(tag)).length,
      compensationCount:tags.filter(tag=>COMPENSATION_TAGS.has(tag)).length,
      complaintCount:complaintRecords.length,
      pendingComplaintCount,
      pendingConfirmCount,
      favoriteTeacherCount:favoriteTeacherIds.length,
      selectedTeacherCount:selectedTeacherIds.length,
      packageCount:studentPackages.length,
      remainingLessons:sum('remainingLessons'),
      pendingLessons:sum('pendingLessons'),
      usedLessons:sum('usedLessons'),
      noShowLessons:sum('noShowLessons'),
      voidedLessons:sum('voidedLessons')
    },
    teacherRelations,
    availableTeachers,
    packages:studentPackages.map(row=>({
      _id:row._id,teacherId:row.teacherId,teacherName:row.teacherName||'',
      subject:row.subject||'',status:row.status||'',accountFrozen:Boolean(row.accountFrozen),frozenAt:row.frozenAt||'',
      totalLessons:Number(row.totalLessons||0),remainingLessons:Number(row.remainingLessons||0),
      pendingLessons:Number(row.pendingLessons||0),usedLessons:Number(row.usedLessons||0),
      noShowLessons:Number(row.noShowLessons||0),voidedLessons:Number(row.voidedLessons||0),
      operationHistory:Array.isArray(row.operationHistory)?row.operationHistory:[]
    })),
    bookingRecords,
    courseRecords:bookingRecords.filter(row=>row.isCourse),
    trialRecords:bookingRecords.filter(row=>TRIAL_TAGS.has(row.lessonTag)),
    giftRecords:bookingRecords.filter(row=>GIFT_TAGS.has(row.lessonTag)),
    compensationRecords:bookingRecords.filter(row=>COMPENSATION_TAGS.has(row.lessonTag)),
    complaintRecords
  };
}
module.exports={buildStudentPanelData};
