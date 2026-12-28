const {filterStudentDataForMode,filterPublicTeachersForMode,isRecordForMode}=require('./dataIsolation');
const {sanitizeTeacher}=require('./teacherProfileSerializer');
function normalizeSelectedTeacherIds(student={}){
  const ids=[...new Set((Array.isArray(student.selectedTeacherIds)?student.selectedTeacherIds:[]).filter(Boolean))];
  if(student.selectedTeacherId&&!ids.includes(student.selectedTeacherId))ids.push(student.selectedTeacherId);
  return ids;
}
function addSelectedTeacherId(student,teacherId){
  const before=normalizeSelectedTeacherIds(student);
  if(before.includes(teacherId))return {before,after:before,primary:student.selectedTeacherId||teacherId,changed:false};
  const after=[...before,teacherId];
  return {before,after,primary:teacherId,changed:true};
}
function removeSelectedTeacherId(student,teacherId){
  const before=normalizeSelectedTeacherIds(student);
  const after=teacherId?before.filter(id=>id!==teacherId):[];
  const oldPrimary=student.selectedTeacherId||'';
  const primary=oldPrimary&&after.includes(oldPrimary)?oldPrimary:(after[after.length-1]||'');
  return {before,after,primary,changed:after.length!==before.length};
}
function toggleFavoriteTeacherId(student,teacherId){
  const before=[...new Set((Array.isArray(student.favoriteTeacherIds)?student.favoriteTeacherIds:[]).filter(Boolean))];
  const wasFavorite=before.includes(teacherId);
  const after=wasFavorite?before.filter(id=>id!==teacherId):[...before,teacherId];
  return {before,after,isFavorite:!wasFavorite,changed:true};
}
function buildMyTeachers({student,teachers=[],teacherUsers=[],packages=[],mode='real'}={}){
  const scoped=filterStudentDataForMode({student,teachers,teacherUsers,packages,bookings:[],mode});
  const usersById=new Map((Array.isArray(teacherUsers)?teacherUsers:[]).filter(Boolean).map(row=>[row._id,row]));
  const validTeachers=(Array.isArray(teachers)?teachers:[]).filter(teacher=>{
    if(!teacher||!teacher._id||!teacher.userId||teacher.isAdmin||teacher.status==='deleted'||!isRecordForMode(teacher,mode))return false;
    const owner=usersById.get(teacher.userId);
    return Boolean(owner&&owner.role==='teacher'&&owner.teacherId===teacher._id&&owner.status!=='deleted'&&isRecordForMode(owner,mode));
  });
  const publicIds=new Set(filterPublicTeachersForMode(validTeachers,teacherUsers,mode).map(row=>row._id));
  const favoriteIds=[...new Set((Array.isArray(student.favoriteTeacherIds)?student.favoriteTeacherIds:[]).filter(Boolean))];
  const selectedIds=normalizeSelectedTeacherIds(student);
  const packageIds=new Set(scoped.packages.map(pkg=>pkg.teacherId));
  const teacherIds=[...new Set([...selectedIds,...favoriteIds,...packageIds].filter(Boolean))];
  const packagesByTeacher=new Map();
  for(const pkg of scoped.packages){
    if(!packagesByTeacher.has(pkg.teacherId))packagesByTeacher.set(pkg.teacherId,[]);
    packagesByTeacher.get(pkg.teacherId).push({
      _id:pkg._id,subject:pkg.subject||'',status:pkg.status||'active',
      totalLessons:Number(pkg.totalLessons||0),remainingLessons:Number(pkg.remainingLessons||0),
      pendingLessons:Number(pkg.pendingLessons||0),usedLessons:Number(pkg.usedLessons||0),
      createdAt:pkg.createdAt||''
    });
  }
  const byId=new Map(validTeachers.map(teacher=>[teacher._id,teacher]));
  return Array.from(teacherIds).map(id=>{
    const raw=byId.get(id);
    if(!raw)return null;
    const canBook=publicIds.has(id);
    const teacherPackages=packagesByTeacher.get(id)||[];
    const statusLabel=canBook?'可预约':raw.status==='off'?'已下架':raw.status==='voided'?'已终止合作':raw.isListed===false?'未上架':raw.dispatchPaused?'暂停接课':'暂不可预约';
    return {
      ...sanitizeTeacher(raw),
      isFavorite:favoriteIds.includes(id),
      isSelected:selectedIds.includes(id),
      canBook,
      statusLabel,
      availabilityLabel:Array.isArray(raw.availableSlots)&&raw.availableSlots.length?raw.availableSlots.slice(0,4).join('、'):'暂未公布可预约时间',
      packageCount:teacherPackages.length,
      packages:teacherPackages,
      hasPackage:teacherPackages.length>0
    };
  }).filter(Boolean);
}
module.exports={buildMyTeachers,normalizeSelectedTeacherIds,addSelectedTeacherId,removeSelectedTeacherId,toggleFavoriteTeacherId};
