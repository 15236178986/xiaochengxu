const { getRecordedLessonCompletedAt } = require('./replayAccess');

const COURSE_STATUSES = new Set([
  'confirmed','pending_review','revision_required','pending_parent_confirm','pending_confirm',
  'completed','reversed','recalled','voided','no_show'
]);
const TRIAL_TAGS = new Set(['trial','comp_trial']);
const GIFT_TAGS = new Set(['teacher_gift','management_gift','gift']);
const COMPENSATION_TAGS = new Set(['courtesy','comp_trial','compensation']);

function count(value) {
  const number=Number(value||0);
  return Number.isFinite(number)&&number>0?number:0;
}
function isCourseRecord(booking, nowValue) {
  if (!booking) return false;
  if (COURSE_STATUSES.has(booking.status) || booking.lessonLog || Number(booking.lessonLogVersion||0)>0) return true;
  return false;
}

function filterLessonLogVersionsForMode(rows, bookingIds, mode) {
  if (mode !== 'real' && mode !== 'demo') throw new Error('invalid data mode: expected real or demo');
  return (Array.isArray(rows) ? rows : []).filter(row => {
    if (!row || !row.bookingId || !bookingIds || !bookingIds.has(row.bookingId)) return false;
    const demoSignals = row.isDemo === true || row.isExample === true || row.isTest === true || row.dataOrigin === 'demo';
    const realSignals = row.isDemo === false || row.dataOrigin === 'real';
    if (demoSignals && realSignals) return false;
    if (demoSignals) return mode === 'demo' && row.isDemo === true && row.dataOrigin === 'demo';
    if (realSignals) return mode === 'real' && row.isDemo === false && row.dataOrigin === 'real';
    // Legacy unmarked versions may inherit real mode only from an already mode-validated real booking.
    return mode === 'real';
  });
}

function statsForRows(rows) {
  return {
    count:rows.length,
    completed:rows.filter(row=>row.status==='completed').length,
    pending:rows.filter(row=>['pending_teacher','confirmed','pending_review','revision_required','pending_parent_confirm','pending_confirm'].includes(row.status)).length,
    voided:rows.filter(row=>row.status==='voided').length,
    noShow:rows.filter(row=>row.status==='no_show').length,
    operationCount:rows.reduce((n,row)=>n+row.operationCount,0),
    lessonLogVersionCount:rows.reduce((n,row)=>n+row.lessonLogVersionCount,0)
  };
}
function buildDataCenterData({users=[],teachers=[],packages=[],bookings=[],lessonLogVersions=[],internals=[],complaints=[],now}={}) {
  const userById=new Map(users.map(row=>[row._id,row]));
  const teacherById=new Map(teachers.map(row=>[row._id,row]));
  const packageById=new Map(packages.map(row=>[row._id,row]));
  const versionsByBooking=new Map();
  for(const version of lessonLogVersions){
    if(!version||!version.bookingId)continue;
    const list=versionsByBooking.get(version.bookingId)||[];
    list.push(version);
    versionsByBooking.set(version.bookingId,list);
  }
  const internalByTeacher=new Map(internals.map(row=>[row.teacherId,row]));
  const complaintsByStudent=new Map();
  for(const complaint of complaints){if(!complaint||!complaint.studentId)continue;const list=complaintsByStudent.get(complaint.studentId)||[];list.push(complaint);complaintsByStudent.set(complaint.studentId,list);}
  const rows=bookings.map(booking=>{
    const student=userById.get(booking.studentId)||{};
    const teacher=teacherById.get(booking.teacherId)||{};
    const pkg=packageById.get(booking.packageId)||{};
    const versions=(versionsByBooking.get(booking._id)||[]).slice().sort((a,b)=>Number(a.version||0)-Number(b.version||0));
    const operationHistory=Array.isArray(booking.operationHistory)?booking.operationHistory:[];
    const log=booking.lessonLog||{};
    return {
      bookingId:booking._id,
      studentId:booking.studentId||'',
      studentName:booking.studentName||student.name||'',
      studentGrade:student.grade||'',
      teacherId:booking.teacherId||'',
      teacherName:booking.teacherName||teacher.name||'',
      subject:booking.subject||'',
      type:booking.type||'',
      lessonTag:booking.lessonTag||booking.type||'',
      status:booking.status||'',
      scheduledAt:booking.scheduledAt||'',
      createdAt:booking.createdAt||'',
      updatedAt:booking.updatedAt||'',
      completedAt:getRecordedLessonCompletedAt(booking),
      durationHours:count(booking.durationHours)||1,
      packageId:booking.packageId||'',
      packageStatus:pkg.status||'',
      replayLink:log.replayLink||'',
      knowledgePoints:log.knowledgePoints||'',
      operationCount:operationHistory.length,
      lessonLogVersionCount:versions.length,
      isCourse:isCourseRecord(booking,now),
      operationHistory,
      lessonLogVersions:versions,
    };
  });
  const studentOrders=rows.map(row=>({...row,perspective:'student'}));
  const teacherOrders=rows.map(row=>({...row,perspective:'teacher'}));
  const courseRows=rows.filter(row=>row.isCourse);
  const studentCourses=courseRows.map(row=>({...row,perspective:'student'}));
  const teacherCourses=courseRows.map(row=>({...row,perspective:'teacher'}));
  const studentRows=users.filter(row=>row.role==='student').map(student=>{
    const studentBookings=rows.filter(row=>row.studentId===student._id);
    const studentPackages=packages.filter(row=>row.studentId===student._id);
    const tags=studentBookings.map(row=>row.lessonTag||row.type);
    const legacyComplaints=Array.isArray(student.complaintRecords)?student.complaintRecords:
      (Array.isArray(student.complaints)?student.complaints:(Array.isArray(student.complaintHistory)?student.complaintHistory:[]));
    const complaintRecords=[...legacyComplaints,...(complaintsByStudent.get(student._id)||[])];
    const selectedTeacherIds=Array.isArray(student.selectedTeacherIds)?student.selectedTeacherIds:(student.selectedTeacherId?[student.selectedTeacherId]:[]);
    const favoriteTeacherIds=Array.isArray(student.favoriteTeacherIds)?student.favoriteTeacherIds:[];
    const pendingComplaintCount=complaintRecords.filter(row=>!['resolved','closed','rejected'].includes(row.status)).length;
    const pendingConfirmCount=studentBookings.filter(row=>['pending_parent_confirm','pending_confirm'].includes(row.status)).length;
    const recentBooking=studentBookings.slice().sort((a,b)=>String(b.updatedAt||b.createdAt||'').localeCompare(String(a.updatedAt||a.createdAt||'')))[0];
    return {
      _id:student._id,name:student.name||'未命名学员',grade:student.grade||'',
      phone:student.phone||'',avatarUrl:student.avatarUrl||'',status:student.status||'active',
      validUntil:student.validUntil||'',updatedAt:student.updatedAt||student.createdAt||'',trialUsedCount:Number(student.trialUsedCount||0),trialQuota:Number(student.trialQuota||0),
      compTrialQuota:Number(student.compTrialQuota||0),managementGiftQuota:Number(student.managementGiftQuota||0),
      selectedTeacherCount:selectedTeacherIds.length,favoriteTeacherCount:favoriteTeacherIds.length,associatedTeacherCount:new Set([...selectedTeacherIds,...favoriteTeacherIds]).size,
      pendingComplaintCount,pendingConfirmCount,recentStatus:recentBooking&&recentBooking.status||'暂无预约',
      bookingCount:studentBookings.length,
      courseCount:studentBookings.filter(row=>row.isCourse).length,
      trialCount:tags.filter(tag=>TRIAL_TAGS.has(tag)).length,
      giftCount:tags.filter(tag=>GIFT_TAGS.has(tag)).length,
      compensationCount:tags.filter(tag=>COMPENSATION_TAGS.has(tag)).length,
      complaintCount:complaintRecords.length,
      totalLessons:studentPackages.reduce((n,p)=>n+count(p.totalLessons),0),
      remainingLessons:studentPackages.reduce((n,p)=>n+count(p.remainingLessons),0),
      pendingLessons:studentPackages.reduce((n,p)=>n+count(p.pendingLessons),0),
      usedLessons:studentPackages.reduce((n,p)=>n+count(p.usedLessons),0),
      noShowLessons:studentPackages.reduce((n,p)=>n+count(p.noShowLessons),0),
      voidedLessons:studentPackages.reduce((n,p)=>n+count(p.voidedLessons),0),
      packageCount:studentPackages.length,
      complaintRecords
    };
  }).sort((a,b)=>String(a.name).localeCompare(String(b.name)));
  const teacherRows=teachers.filter(row=>!row.isAdmin).map(teacher=>{
    const teacherBookings=rows.filter(row=>row.teacherId===teacher._id);
    const teacherPackages=packages.filter(row=>row.teacherId===teacher._id);
    const internal=internalByTeacher.get(teacher._id)||{};
    return {
      _id:teacher._id,name:teacher.name||'未命名教师',status:teacher.status||'active',
      auditStatus:teacher.auditStatus||'',cooperationStatus:teacher.cooperationStatus||'active',
      avatarUrl:teacher.avatarUrl||'',subjects:teacher.subjects||[],
      internalGrade:internal.internalGrade||'',internalScore:internal.internalScore||0,
      bookingCount:teacherBookings.length,
      courseCount:teacherBookings.filter(row=>row.isCourse).length,
      completedCount:teacherBookings.filter(row=>row.status==='completed').length,
      pendingCount:teacherBookings.filter(row=>['pending_teacher','confirmed','pending_review','revision_required','pending_parent_confirm','pending_confirm'].includes(row.status)).length,
      packageCount:teacherPackages.length,
      remainingLessons:teacherPackages.reduce((n,p)=>n+count(p.remainingLessons),0),
      usedLessons:teacherPackages.reduce((n,p)=>n+count(p.usedLessons),0),
      voidedLessons:teacherPackages.reduce((n,p)=>n+count(p.voidedLessons),0),
      violationCount:Array.isArray(internal.violations)?internal.violations.length:0
    };
  }).sort((a,b)=>String(a.name).localeCompare(String(b.name)));
  const allCategoryRows=[studentOrders,teacherOrders,studentCourses,teacherCourses];
  const uniqueIds=new Set(allCategoryRows.flat().map(row=>row.bookingId));
  const uniqueOrderIds=new Set(bookings.map(row=>row._id));
  const uniqueCourseIds=new Set(courseRows.map(row=>row.bookingId));
  const categoryStats={
    studentOrders:statsForRows(studentOrders),
    teacherOrders:statsForRows(teacherOrders),
    studentCourses:statsForRows(studentCourses),
    teacherCourses:statsForRows(teacherCourses)
  };
  return {
    summary:{
      studentCount:studentRows.length,
      teacherCount:teacherRows.length,
      packageCount:packages.length,
      uniqueOrders:uniqueOrderIds.size,
      uniqueCourses:uniqueCourseIds.size,
      uniqueRecordsAcrossFourCategories:uniqueIds.size,
      categoryRowCountSum:allCategoryRows.reduce((n,list)=>n+list.length,0),
      operationHistoryCount:rows.reduce((n,row)=>n+row.operationCount,0),
      lessonLogVersionCount:rows.reduce((n,row)=>n+row.lessonLogVersionCount,0),
      complaintCount:complaints.length
    },
    categoryStats,
    studentOrders,teacherOrders,studentCourses,teacherCourses,
    studentRows,teacherRows
  };
}

module.exports={buildDataCenterData,isCourseRecord,statsForRows,filterLessonLogVersionsForMode};
