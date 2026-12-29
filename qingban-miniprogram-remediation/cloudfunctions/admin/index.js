const cloud = require('wx-server-sdk');
const lessonFlow = require("./lessonFlow");
const demoData = require("./demoData");
const { isExplicitRealRecord, assertOperationalStudent, assertOperationalTeacher, assertOperationalTeacherInternal, assertOperationalPackage, assertOperationalPackageOwnership } = require("./operationalGuard");
const { createWorkbookBuffer } = require("./exportXlsx");
const { getAllRows } = require('./paginatedRows');
const { buildVoidRemainingUpdate, buildAdjustRemainingUpdate, buildSoftDeleteUpdate } = require('./packageLedger');
const { assertNoActivePackageDuplicate, assertPackageCanReceiveRenewal } = require('./packageAssignment');
const { assertPackageModeOwnership } = require('./packageModeGuard');
const { buildTeacherPanelData } = require('./teacherPanelData');
const { buildDataCenterData, filterLessonLogVersionsForMode } = require('./dataCenter');
const { buildStudentPanelData } = require('./studentPanelData');
const { createDataCenterWorkbookBuffer } = require('./dataCenterExport');
const { buildOperationLog } = require('./operationLog');
const { buildComplaintWorkbookBuffer } = require('./complaintExport');
const { createOperationLogWorkbookBuffer } = require('./operationLogExport');
const { assertMiscreatedStudentDeletable, assertMiscreatedBookingDeletable } = require('./miscreatedDelete');
const { assertTeacherModeOwnership } = require('./teacherModeGuard');
const { buildTeacherLifecycleUpdate } = require('./teacherLifecycle');
const { buildAccountAccessTransition } = require('./accountLifecycle');
const { buildDataClassificationOverview } = require('./dataClassification');
const COLLECTIONS = ['users','teachers','teacher_internal','packages','bookings','invite_codes','complaints','lesson_log_versions'];
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;


async function requireAdmin(openid) {
  const res = await db.collection('users').where({ _openid: openid }).limit(1).get();
  const user = res.data && res.data[0];
  if (!user || user.role !== 'admin' || user.isDemo !== false || user.dataOrigin !== 'real') {
    throw new Error('无权限：仅明确标记为真实数据的管理员可执行此操作');
  }
  return user;
}

function makeCode(prefix) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 4; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return `${prefix}-2026-${s}`;
}

function withinRange(isoStr, startDate, endDate) {
  if (!isoStr) return false;
  const ts = new Date(isoStr).getTime();
  if (startDate) {
    const st = new Date(`${startDate}T00:00:00.000Z`).getTime();
    if (ts < st) return false;
  }
  if (endDate) {
    const et = new Date(`${endDate}T23:59:59.999Z`).getTime();
    if (ts > et) return false;
  }
  return true;
}

function isDemoRecord(row) {
  if (!row || row.isDemo === false || row.dataOrigin === 'real') return false;
  return row.isDemo === true || row.isExample === true || row.isTest === true || row.dataOrigin === 'demo';
}

async function getModeOperationLogRows(db, dataMode, adminUser) {
  const [uRes,tRes,tiRes,pRes,bRes,cRes,complaintRes] = await Promise.all([
    getAllRows(db,'users'),getAllRows(db,'teachers'),getAllRows(db,'teacher_internal'),
    getAllRows(db,'packages'),getAllRows(db,'bookings'),getAllRows(db,'invite_codes'),getAllRows(db,'complaints')
  ]);
  const scoped = demoData.filterDataForMode({
    users:uRes.data||[],teachers:tRes.data||[],internals:tiRes.data||[],
    packages:pRes.data||[],bookings:bRes.data||[],codes:cRes.data||[],includeDeleted:true
  },dataMode);
  const bookingById=new Map((scoped.bookings||[]).map(row=>[row._id,row]));
  const studentIds=new Set((scoped.users||[]).filter(row=>row.role==='student').map(row=>row._id));
  const teacherIds=new Set((scoped.teachers||[]).map(row=>row._id));
  const complaints=(complaintRes.data||[]).filter(row=>{const booking=bookingById.get(row.bookingId);return demoData.belongsToMode(row,dataMode)&&Boolean(booking)&&studentIds.has(row.studentId)&&teacherIds.has(row.teacherId)&&booking.studentId===row.studentId&&booking.teacherId===row.teacherId;});
  return buildOperationLog({...scoped,complaints,admin:adminUser,mode:dataMode});
}

function filterOperationLogRows(rows,event={}) {
  const query=String(event.query||'').trim().toLowerCase();
  const objectType=String(event.objectType||'').trim();
  const operatorRole=String(event.operatorRole||'').trim();
  return rows.filter(row=>{
    if(objectType && objectType!=='all' && row.objectType!==objectType)return false;
    if(operatorRole && operatorRole!=='all' && row.operatorRole!==operatorRole)return false;
    if(event.startDate && !withinRange(row.operatedAt,event.startDate,''))return false;
    if(event.endDate && !withinRange(row.operatedAt,'',event.endDate))return false;
    if(query && ![row.objectType,row.objectName,row.objectId,row.operatorId,row.operatorName,row.operatorRole,row.operationType,row.actionCode].some(value=>String(value||'').toLowerCase().includes(query)))return false;
    return true;
  });
}
exports.main = async (event) => {
  const { action } = event || {};
  const openid = cloud.getWXContext().OPENID;
  const now = new Date();
  const nowIso = now.toISOString();

  try {
    const dataMode = event && event.dataMode !== undefined ? event.dataMode : 'real';
    if (dataMode !== 'real' && dataMode !== 'demo') throw new Error('invalid data mode: expected real or demo');
    const adminUser = await requireAdmin(openid);
    if (dataMode === 'real' && (event.previewRole === 'student' || event.previewRole === 'teacher')) {
      return { ok: false, message: '管理员在学生端/教师端预览时为只读模式，禁止执行管理操作。' };
    }
    const demoModeRestrictedActions = new Set([
      'generateInviteCode', 'reissueInviteCode', 'resetUserBinding', 'updateConfig'
    ]);
    if (dataMode === 'demo' && demoModeRestrictedActions.has(action)) {
      return { ok:false,message:'该操作属于真实账号绑定或全局系统配置，不属于示例业务数据；示例模式已禁止执行，未修改任何数据。' };
    }
    const assertBookingInMode = async bookingId => {
      if (!bookingId) throw new Error('缺少课程记录ID');
      const [bookingRes, usersRes, teachersRes, packagesRes] = await Promise.all([
        db.collection('bookings').doc(bookingId).get(),
        getAllRows(db, 'users'),
        getAllRows(db, 'teachers'),
        getAllRows(db, 'packages')
      ]);
      const booking = bookingRes && bookingRes.data;
      const scoped = demoData.filterDataForMode({
        users: usersRes.data || [],
        teachers: teachersRes.data || [],
        packages: packagesRes.data || [],
        bookings: booking ? [booking] : []
      }, dataMode);
      if (!scoped.bookings.some(row => row._id === bookingId)) {
        throw new Error('课程记录不属于当前数据模式，或关联身份不完整；已拒绝操作');
      }
      return booking;
    };
    const assertTeacherInMode = async (tx, teacherId) => {
      if (!teacherId) throw new Error('缺少教师ID');
      const ref = tx.collection('teachers').doc(teacherId);
      const teacherRes = await ref.get();
      const teacher = teacherRes && teacherRes.data;
      if (!teacher) throw new Error('教师不存在');
      const ownerRes = teacher.userId
        ? await tx.collection('users').doc(teacher.userId).get()
        : { data: null };
      const owner = ownerRes && ownerRes.data;
      assertTeacherModeOwnership({ teacher, owner }, dataMode);
      return { ref, teacher, owner };
    };
    const assertStudentInMode = async (tx, studentId) => {
      if (!studentId) throw new Error('缺少学员ID');
      const ref=tx.collection('users').doc(studentId);
      const res=await ref.get();
      const student=res&&res.data;
      if(!student||student.role!=='student'||!demoData.belongsToMode(student,dataMode)){
        throw new Error('学员不存在或不属于当前数据模式，已拒绝操作');
      }
      return {ref,student};
    };
    const assertTeacherInternalInMode = (internal,teacherId) => {
      if(!internal||internal.teacherId!==teacherId||!demoData.belongsToMode(internal,dataMode)){
        throw new Error('教师内部资料不存在或不属于当前数据模式，已拒绝操作');
      }
      return internal;
    };
    const assertPackageInMode = async (tx, packageId) => {
      if (!packageId) throw new Error('缺少课时包ID');
      const ref = tx.collection('packages').doc(packageId);
      const packageRes = await ref.get();
      const pkg = packageRes && packageRes.data;
      if (!pkg) throw new Error('课时包不存在');
      const studentRes = await tx.collection('users').doc(pkg.studentId).get();
      const teacherRes = await tx.collection('teachers').doc(pkg.teacherId).get();
      const student = studentRes && studentRes.data;
      const teacher = teacherRes && teacherRes.data;
      const ownerRes = teacher && teacher.userId
        ? await tx.collection('users').doc(teacher.userId).get()
        : { data: null };
      const owner = ownerRes && ownerRes.data;
      assertPackageModeOwnership({ pkg, student, teacher, owner }, dataMode);
      return { ref, pkg, student, teacher, owner };
    };
    if (action === 'listDemoData') return await demoData.list(db);
    if (action === 'previewDeleteDemoData') return await demoData.previewDelete(db, openid);
    if (action === 'tagKnownDemoRecords') { if (event.confirm !== true) return {ok:false,message:'需要确认后才能标记示例数据'}; return await demoData.tagKnownDemoRecords(db, openid); }
    if (action === 'deleteDemoData') { if (event.confirm !== true) return {ok:false,message:'需要明确确认后才能清理示例数据'}; return await demoData.deleteAll(db, openid); }

    if (action === 'listComplaints') {
      const all = await getAllRows(db,'complaints');
      const studentRows = await getAllRows(db,'users');
      const teacherRows = await getAllRows(db,'teachers');
      const bookingRows = await getAllRows(db,'bookings');
      const students = new Set(demoData.filterDataForMode({users:studentRows,teachers:teacherRows,bookings:bookingRows},dataMode).users.filter(row=>row.role==='student').map(row=>row._id));
      const teachers = new Set(demoData.filterDataForMode({users:studentRows,teachers:teacherRows,bookings:bookingRows},dataMode).teachers.map(row=>row._id));
      const bookings = new Set(demoData.filterDataForMode({users:studentRows,teachers:teacherRows,bookings:bookingRows},dataMode).bookings.map(row=>row._id));
      const rows = all.filter(row=>demoData.belongsToMode(row,dataMode)&&students.has(row.studentId)&&teachers.has(row.teacherId)&&bookings.has(row.bookingId));
      const status = String(event.status||'all');
      const query = String(event.query||'').trim().toLowerCase();
      const filtered = rows.filter(row=>(status==='all'||row.status===status)&&(!query||[row.studentName,row.teacherName,row.subject,row.problemType,row.description,row.bookingId].some(value=>String(value||'').toLowerCase().includes(query))));
      filtered.sort((a,b)=>String(b.createdAt||'').localeCompare(String(a.createdAt||'')));
      const pageSize=Math.max(1,Math.min(100,Number(event.pageSize)||20));
      const page=Math.max(1,Number(event.page)||1);
      return {ok:true,dataMode,total:filtered.length,page,pageSize,totalPages:Math.ceil(filtered.length/pageSize),rows:filtered.slice((page-1)*pageSize,page*pageSize)};
    }
    if (action === 'exportComplaintsXlsx') {
      const [all,studentRows,teacherRows,bookingRows]=await Promise.all([
        getAllRows(db,'complaints'),getAllRows(db,'users'),getAllRows(db,'teachers'),getAllRows(db,'bookings')
      ]);
      const scoped=demoData.filterDataForMode({users:studentRows,teachers:teacherRows,bookings:bookingRows},dataMode);
      const studentIds=new Set(scoped.users.filter(row=>row.role==='student').map(row=>row._id));
      const teacherIds=new Set(scoped.teachers.map(row=>row._id));
      const bookingById=new Map(scoped.bookings.map(row=>[row._id,row]));
      const status=String(event.status||'all'),query=String(event.query||'').trim().toLowerCase();
      const rows=all.filter(row=>{
        const booking=bookingById.get(row.bookingId);
        if(!demoData.belongsToMode(row,dataMode)||!booking||!studentIds.has(row.studentId)||!teacherIds.has(row.teacherId)||booking.studentId!==row.studentId||booking.teacherId!==row.teacherId)return false;
        if(status!=='all'&&row.status!==status)return false;
        return !query||[row.studentName,row.teacherName,row.subject,row.problemType,row.description,row.bookingId].some(value=>String(value||'').toLowerCase().includes(query));
      });
      const buffer=buildComplaintWorkbookBuffer(rows,require('xlsx'));
      const datePart=now.toISOString().slice(0,10).replace(/-/g,'');
      const fileName=`青伴课堂_投诉登记_${datePart}.xlsx`;
      const uploaded=await cloud.uploadFile({cloudPath:`complaint-exports/${Date.now()}-${fileName}`,fileContent:buffer});
      return {ok:true,fileID:uploaded.fileID,fileName,count:rows.length,dataMode};
    }

    if (action === 'updateComplaint') {
      const {complaintId,status,note}=event;
      if(!complaintId||!['pending','processing','resolved'].includes(status))return {ok:false,message:'投诉处理状态无效'};
      const detail=String(note||'').trim();
      if(detail.length>1000)return {ok:false,message:'处理记录最多1000字'};
      const updated=await db.runTransaction(async tx=>{
        const ref=tx.collection('complaints').doc(complaintId);
        const result=await ref.get();
        const complaint=result&&result.data;
        if(!complaint||!demoData.belongsToMode(complaint,dataMode))throw new Error('投诉记录不存在或不属于当前数据模式');
        const [studentResult,teacherResult,bookingResult]=await Promise.all([
          tx.collection('users').doc(complaint.studentId).get(),
          tx.collection('teachers').doc(complaint.teacherId).get(),
          tx.collection('bookings').doc(complaint.bookingId).get()
        ]);
        const student=studentResult&&studentResult.data,teacher=teacherResult&&teacherResult.data,booking=bookingResult&&bookingResult.data;
        if(!student||!teacher||!booking||!demoData.belongsToMode(student,dataMode)||!demoData.belongsToMode(teacher,dataMode)||!demoData.belongsToMode(booking,dataMode)||booking.studentId!==student._id||booking.teacherId!==teacher._id)throw new Error('投诉关联对象不完整或跨数据模式，已拒绝处理');
        const history=[...(complaint.operationHistory||[]),{action:'admin_update_complaint',by:openid,at:nowIso,before:complaint.status||'pending',after:status,note:detail,dataMode}];
        await ref.update({data:{status,resolutionNote:detail,handledBy:openid,handledAt:nowIso,operationHistory:history,updatedAt:nowIso}});
        return {status,resolutionNote:detail};
      });
      return {ok:true,...updated};
    }

    if (action === 'getDataCenter') {
      const [uRes,tRes,tiRes,pRes,bRes,vRes,cRes,complaintRes] = await Promise.all([
        getAllRows(db,'users'),getAllRows(db,'teachers'),getAllRows(db,'teacher_internal'),
        getAllRows(db,'packages'),getAllRows(db,'bookings'),getAllRows(db,'lesson_log_versions'),getAllRows(db,'invite_codes'),getAllRows(db,'complaints')
      ]);
      const scoped = demoData.filterDataForMode({
        users:uRes.data||[],teachers:tRes.data||[],internals:tiRes.data||[],
        packages:pRes.data||[],bookings:bRes.data||[],codes:cRes.data||[]
      },dataMode);
      const bookingById = new Map(scoped.bookings.map(row=>[row._id,row]));
      const studentIds = new Set(scoped.users.filter(row=>row.role==='student').map(row=>row._id));
      const teacherIds = new Set(scoped.teachers.map(row=>row._id));
      const complaintRows = (complaintRes.data||[]).filter(row=>{
        const booking=bookingById.get(row.bookingId);
        return demoData.belongsToMode(row,dataMode)&&Boolean(booking)&&studentIds.has(row.studentId)&&teacherIds.has(row.teacherId)&&booking.studentId===row.studentId&&booking.teacherId===row.teacherId;
      });
      const bookingIds = new Set(scoped.bookings.map(row=>row._id));
      const versions = filterLessonLogVersionsForMode(vRes.data||[],bookingIds,dataMode);
      const data = buildDataCenterData({
        users:scoped.users,teachers:scoped.teachers,internals:scoped.internals,
        packages:scoped.packages,bookings:scoped.bookings,lessonLogVersions:versions,complaints:complaintRows,now:nowIso
      });
      const historyScoped = demoData.filterDataForMode({
        users:uRes.data||[],teachers:tRes.data||[],internals:tiRes.data||[],
        packages:pRes.data||[],bookings:bRes.data||[],codes:cRes.data||[],includeDeleted:true
      },dataMode);
      data.summary.operationHistoryCount = buildOperationLog({...historyScoped,admin:adminUser,mode:dataMode}).length;
      const allowed = new Set(['studentOrders','teacherOrders','studentCourses','teacherCourses']);
      const pageType = allowed.has(event.pageType) ? event.pageType : 'studentOrders';
      const query = String(event.query||'').trim().toLowerCase();
      const filters = event.filters && typeof event.filters==='object' ? event.filters : {};
      let rows = data[pageType].filter(row=>{
        if(query && ![row.bookingId,row.studentName,row.teacherName,row.subject,row.status,row.lessonTag].some(value=>String(value||'').toLowerCase().includes(query))) return false;
        if(filters.status && row.status!==filters.status) return false;
        if(filters.subject && row.subject!==filters.subject) return false;
        if(filters.type && row.type!==filters.type) return false;
        if(filters.startDate && !withinRange(row.scheduledAt||row.createdAt,filters.startDate,'')) return false;
        if(filters.endDate && !withinRange(row.scheduledAt||row.createdAt,'',filters.endDate)) return false;
        return true;
      });
      rows.sort((a,b)=>new Date(b.scheduledAt||b.updatedAt||b.createdAt||0)-new Date(a.scheduledAt||a.updatedAt||a.createdAt||0));
      const pageSize=Math.max(1,Math.min(100,Number(event.pageSize)||20));
      const page=Math.max(1,Number(event.page)||1);
      const total=rows.length;
      const pageRows=rows.slice((page-1)*pageSize,page*pageSize);
      return {ok:true,dataMode,summary:data.summary,categoryStats:data.categoryStats,pageType,page,pageSize,total,totalPages:Math.ceil(total/pageSize),rows:pageRows,studentRows:data.studentRows,teacherRows:data.teacherRows,subjects:[...new Set(scoped.bookings.map(row=>row.subject).filter(Boolean))].sort()};
    }
    if (action === 'getStudentManagementList') {
      const [uRes,tRes,tiRes,pRes,bRes,vRes,complaintRes]=await Promise.all([
        getAllRows(db,'users'),getAllRows(db,'teachers'),getAllRows(db,'teacher_internal'),
        getAllRows(db,'packages'),getAllRows(db,'bookings'),getAllRows(db,'lesson_log_versions'),getAllRows(db,'complaints')
      ]);
      const scoped=demoData.filterDataForMode({users:uRes.data||[],teachers:tRes.data||[],internals:tiRes.data||[],packages:pRes.data||[],bookings:bRes.data||[]},dataMode);
      const bookingById=new Map(scoped.bookings.map(row=>[row._id,row]));
      const studentIds=new Set(scoped.users.filter(row=>row.role==='student').map(row=>row._id));
      const teacherIds=new Set(scoped.teachers.map(row=>row._id));
      const complaints=(complaintRes.data||[]).filter(row=>{
        const booking=bookingById.get(row.bookingId);
        return demoData.belongsToMode(row,dataMode)&&Boolean(booking)&&studentIds.has(row.studentId)&&teacherIds.has(row.teacherId)&&booking.studentId===row.studentId&&booking.teacherId===row.teacherId;
      });
      const versions=filterLessonLogVersionsForMode(vRes.data||[],new Set(scoped.bookings.map(row=>row._id)),dataMode);
      const data=buildDataCenterData({users:scoped.users,teachers:scoped.teachers,internals:scoped.internals,packages:scoped.packages,bookings:scoped.bookings,lessonLogVersions:versions,complaints,now:nowIso});
      const query=String(event.query||'').trim().toLowerCase();
      const status=String(event.status||'all');
      const rows=data.studentRows.filter(row=>(status==='all'||row.status===status)&&(!query||[row.name,row.phone,row.grade,row._id].some(value=>String(value||'').toLowerCase().includes(query))));
      const sort=String(event.sort||'updatedAt');
      rows.sort((a,b)=>{
        if(sort==='name')return String(a.name||'').localeCompare(String(b.name||''),'zh-CN');
        if(sort==='bookings')return Number(b.bookingCount||0)-Number(a.bookingCount||0);
        if(sort==='remainingLessons')return Number(b.remainingLessons||0)-Number(a.remainingLessons||0);
        if(sort==='pendingComplaints')return Number(b.pendingComplaintCount||0)-Number(a.pendingComplaintCount||0);
        return String(b.updatedAt||'').localeCompare(String(a.updatedAt||''))||String(a.name||'').localeCompare(String(b.name||''),'zh-CN');
      });
      const pageSize=Math.max(1,Math.min(100,Number(event.pageSize)||20));
      const page=Math.max(1,Number(event.page)||1);
      return {ok:true,dataMode,total:rows.length,page,pageSize,totalPages:Math.ceil(rows.length/pageSize),rows:rows.slice((page-1)*pageSize,page*pageSize)};
    }

    if (action === 'getStudentPanelData') {
      const [uRes,tRes,pRes,bRes,vRes,complaintRes] = await Promise.all([
        getAllRows(db,'users'),getAllRows(db,'teachers'),getAllRows(db,'packages'),
        getAllRows(db,'bookings'),getAllRows(db,'lesson_log_versions'),getAllRows(db,'complaints')
      ]);
      const scoped = demoData.filterDataForMode({
        users:uRes.data||[],teachers:tRes.data||[],packages:pRes.data||[],bookings:bRes.data||[]
      },dataMode);
      const student = scoped.users.find(row=>row._id===event.studentId&&row.role==='student');
      if(!student) return {ok:false,message:'学员不存在或不属于当前数据模式'};
      const bookingById=new Map(scoped.bookings.map(row=>[row._id,row]));
      const complaintRows=(complaintRes.data||[]).filter(row=>{
        const booking=bookingById.get(row.bookingId);
        return demoData.belongsToMode(row,dataMode)&&row.studentId===student._id&&Boolean(booking)&&booking.studentId===row.studentId&&booking.teacherId===row.teacherId;
      });
      const bookingIds=new Set(scoped.bookings.map(row=>row._id));
      const versions = filterLessonLogVersionsForMode(vRes.data||[],bookingIds,dataMode);
      return {ok:true,dataMode,...buildStudentPanelData({student,bookings:scoped.bookings.filter(row=>row.studentId===student._id),packages:scoped.packages.filter(row=>row.studentId===student._id),teachers:scoped.teachers,teacherUsers:scoped.users,lessonLogVersions:versions,complaints:complaintRows,now:nowIso})};
    }
    if (action === 'exportDataCenterXlsx') {
      const [uRes,tRes,tiRes,pRes,bRes,vRes,complaintRes] = await Promise.all([
        getAllRows(db,'users'),getAllRows(db,'teachers'),getAllRows(db,'teacher_internal'),
        getAllRows(db,'packages'),getAllRows(db,'bookings'),getAllRows(db,'lesson_log_versions'),getAllRows(db,'complaints')
      ]);
      const scoped=demoData.filterDataForMode({users:uRes.data||[],teachers:tRes.data||[],internals:tiRes.data||[],packages:pRes.data||[],bookings:bRes.data||[]},dataMode);
      const bookingById=new Map(scoped.bookings.map(row=>[row._id,row]));
      const studentIds=new Set(scoped.users.filter(row=>row.role==='student').map(row=>row._id));
      const teacherIds=new Set(scoped.teachers.map(row=>row._id));
      const complaintRows=(complaintRes.data||[]).filter(row=>{const booking=bookingById.get(row.bookingId);return demoData.belongsToMode(row,dataMode)&&Boolean(booking)&&studentIds.has(row.studentId)&&teacherIds.has(row.teacherId)&&booking.studentId===row.studentId&&booking.teacherId===row.teacherId;});
      const bookingIds=new Set(scoped.bookings.map(row=>row._id));
      const versions = filterLessonLogVersionsForMode(vRes.data||[],bookingIds,dataMode);
      const data=buildDataCenterData({users:scoped.users,teachers:scoped.teachers,internals:scoped.internals,packages:scoped.packages,bookings:scoped.bookings,lessonLogVersions:versions,complaints:complaintRows,now:nowIso});
      const allowed=new Set(['studentOrders','teacherOrders','studentCourses','teacherCourses']);
      const pageType=allowed.has(event.pageType)?event.pageType:'studentOrders';
      let rows=data[pageType];
      const query=String(event.query||'').trim().toLowerCase();
      if(query) rows=rows.filter(row=>[row.bookingId,row.studentName,row.teacherName,row.subject,row.status,row.lessonTag].some(value=>String(value||'').toLowerCase().includes(query)));
      const XLSX=require('xlsx');
      const buffer=createDataCenterWorkbookBuffer(pageType,rows,XLSX);
      const datePart=now.toISOString().slice(0,10).replace(/-/g,'');
      const fileName=`青伴课堂_${pageType}_${datePart}.xlsx`;
      const uploaded=await cloud.uploadFile({cloudPath:`data-center-exports/${Date.now()}-${fileName}`,fileContent:buffer});
      return {ok:true,fileID:uploaded.fileID,fileName,count:rows.length,pageType,dataMode};
    }

    if (action === 'getDataClassificationOverview') {
      const results=await Promise.all(COLLECTIONS.map(name=>getAllRows(db,name)));
      const source=Object.fromEntries(COLLECTIONS.map((name,index)=>[name,results[index].data||[]]));
      return {ok:true,...buildDataClassificationOverview(source),checkedAt:nowIso};
    }
    if (action === 'exportDataClassificationXlsx') {
      const results=await Promise.all(COLLECTIONS.map(name=>getAllRows(db,name)));
      const source=Object.fromEntries(COLLECTIONS.map((name,index)=>[name,results[index].data||[]]));
      const overview=buildDataClassificationOverview(source);
      const XLSX=require('xlsx');
      const headers=['数据集合','记录ID','名称','分类状态','异常原因','isDemo','dataOrigin','创建时间'];
      const rows=overview.anomalies.map(row=>[row.collection,row.id,row.name,row.mode,row.reason,row.isDemo,row.dataOrigin,row.createdAt]);
      const worksheet=XLSX.utils.aoa_to_sheet([headers,...rows]);
      worksheet['!cols']=headers.map(label=>({wch:Math.max(14,label.length*2+4)}));
      const workbook=XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook,worksheet,'未分类与冲突记录');
      const buffer=XLSX.write(workbook,{type:'buffer',bookType:'xlsx',cellDates:false});
      const datePart=now.toISOString().slice(0,10).replace(/-/g,'');
      const uploaded=await cloud.uploadFile({cloudPath:'data-classification-audits/'+Date.now()+'-青伴课堂_数据分类核查_'+datePart+'.xlsx',fileContent:buffer});
      return {ok:true,fileID:uploaded.fileID,count:overview.anomalies.length,summary:overview.summary};
    }

    if (action === 'getOperationLogOverview') {
      const allRows = await getModeOperationLogRows(db,dataMode,adminUser);
      const rows = filterOperationLogRows(allRows,event);
      const pageSize=Math.max(1,Math.min(100,Number(event.pageSize)||20));
      const page=Math.max(1,Number(event.page)||1);
      const total=rows.length;
      const objectTypes={};
      const operatorRoles={};
      for(const row of allRows){
        objectTypes[row.objectType]=(objectTypes[row.objectType]||0)+1;
        operatorRoles[row.operatorRole]=(operatorRoles[row.operatorRole]||0)+1;
      }
      return {
        ok:true,dataMode,rows:rows.slice((page-1)*pageSize,page*pageSize),
        page,pageSize,total,totalPages:Math.ceil(total/pageSize),
        summary:{total:allRows.length,objectTypes,operatorRoles}
      };
    }
    if (action === 'exportOperationLogXlsx') {
      const allRows = await getModeOperationLogRows(db,dataMode,adminUser);
      const rows = filterOperationLogRows(allRows,event);
      const XLSX=require('xlsx');
      const buffer=createOperationLogWorkbookBuffer(rows,XLSX);
      const datePart=now.toISOString().slice(0,10).replace(/-/g,'');
      const fileName=`青伴课堂_操作记录_${datePart}.xlsx`;
      const uploaded=await cloud.uploadFile({cloudPath:`operation-log-exports/${Date.now()}-${fileName}`,fileContent:buffer});
      return {ok:true,fileID:uploaded.fileID,fileName,count:rows.length,dataMode};
    }

    if (action === 'getDashboard') {
      const { teacherId, studentId, startDate, endDate, subject, lessonTag, status } = event;
      const [uRes, tRes, tiRes, pRes, bRes, cRes, cfgRes] = await Promise.all([
        getAllRows(db, 'users'),
        getAllRows(db, 'teachers'),
        getAllRows(db, 'teacher_internal'),
        getAllRows(db, 'packages'),
        getAllRows(db, 'bookings'),
        getAllRows(db, 'invite_codes'),
        db.collection('app_config').doc('global_config').get().catch(() => ({ data: {} }))
      ]);

      const allUsers = uRes.data || [];
      const allTeachers = tRes.data || [];
      const allPackages = pRes.data || [];
      const allBookings = bRes.data || [];
      const allCodes = cRes.data || [];
      const mode = event.dataMode || 'real';
      const operational = demoData.filterDataForMode({
        users: allUsers,
        teachers: allTeachers,
        packages: allPackages,
        bookings: allBookings,
        codes: allCodes,
        internals: tiRes.data || []
      }, mode);
      const students = operational.users.filter((u) => u.role === 'student');
      const teachers = operational.teachers;
      const internals = operational.internals;
      const realPackages = operational.packages;
      const realBookings = operational.bookings;
      const realCodes = operational.codes;

      let bookings = realBookings;
      let packages = realPackages;
      if (teacherId) {
        bookings = bookings.filter((b) => b.teacherId === teacherId);
        packages = packages.filter((p) => p.teacherId === teacherId);
      }
      if (studentId) {
        bookings = bookings.filter((b) => b.studentId === studentId);
        packages = packages.filter((p) => p.studentId === studentId);
      }
      if (startDate || endDate) {
        bookings = bookings.filter((b) => withinRange(b.scheduledAt || b.createdAt, startDate, endDate));
      }
      if (subject) bookings = bookings.filter(b => b.subject === subject);
      if (lessonTag) bookings = bookings.filter(b => (b.lessonTag || b.type) === lessonTag);
      if (status) bookings = bookings.filter(b => b.status === status);

      const pendingTeachers = teachers.filter((t) => t.auditStatus === 'pending' && !t.isAdmin).length;
      const pendingReview = realBookings.filter(b => b.status === 'pending_review').length;
      const pendingParentConfirm = realBookings.filter(b => b.status === 'pending_parent_confirm' || b.status === 'pending_confirm').length;
      const pendingConfirmOver24 = realBookings.filter((b) => {
        if (b.status !== 'pending_confirm' || !b.submittedAt) return false;
        return (now.getTime() - new Date(b.submittedAt).getTime()) > 24 * 3600 * 1000;
      }).length;
      const pendingClosePackages = realPackages.filter((p) => p.status === 'pending_close').length;

      // Conversion excludes courtesy lessons
      const trialCompleted = bookings.filter((b) => (b.type === 'trial' || b.type === 'comp_trial') && b.status === 'completed').length;
      const convertedStudents = new Set(packages.map((p) => p.studentId)).size;

      return {
        ok: true,
        dataMode: mode,
        todos: {
          pendingTeachers,
          pendingReview,
          pendingParentConfirm,
          pendingConfirmOver24,
          pendingClosePackages
        },
        metrics: {
          totalBookings: bookings.length,
          completedCount: bookings.filter(b => b.status === 'completed').length,
          pendingCount: bookings.filter(b => ['pending_teacher','confirmed','pending_review','revision_required','pending_parent_confirm','pending_confirm'].includes(b.status)).length,
          voidedCount: bookings.filter(b => b.status === 'voided').length,
          voidedFormalCount: bookings.filter(b => b.status === 'voided' && b.type === 'formal').length,
          voidedNonFormalCount: bookings.filter(b => b.status === 'voided' && b.type !== 'formal').length,
          completedFormal: bookings.filter((b) => b.type === 'formal' && b.status === 'completed').length,
          completedTrial: trialCompleted,
          teacherGiftCount: bookings.filter((b) => (b.lessonTag || b.type) === 'teacher_gift').length,
          managementGiftCount: bookings.filter((b) => (b.lessonTag || b.type) === 'management_gift').length,
          trialCount: bookings.filter((b) => ['trial','comp_trial'].includes(b.lessonTag || b.type)).length,
          courtesyCount: bookings.filter((b) => ((b.lessonTag || b.type) === 'courtesy')).length,
          giftCount: bookings.filter((b) => (b.lessonTag || b.type) === 'gift').length,
          otherNonFormalCount: bookings.filter((b) => (b.lessonTag || b.type) === 'other_nonformal').length,
          noShowCount: bookings.filter((b) => b.status === 'no_show').length,
          activePackages: packages.filter((p) => p.status === 'active').length,
          conversionRate: trialCompleted > 0 ? Math.min(100, Math.round((convertedStudents / trialCompleted) * 100)) : 0
        },
        subjects: [...new Set(realBookings.map(b => b.subject).filter(Boolean))].sort(),
        teachers: teachers.filter((t) => !t.isAdmin && Boolean(t.userId) && t.status !== 'deleted').map((t) => ({
          ...t,
          accountStatus:(allUsers.find(user=>user._id===t.userId)||{}).status||'active',
          accountValidUntil:(allUsers.find(user=>user._id===t.userId)||{}).validUntil||'',
          pendingReceiptCount:allBookings.filter(row=>row.teacherId===t._id&&['pending_review','revision_required'].includes(row.status)).length,
          teacherGiftQuota: Number(t.teacherGiftQuota || 0),
          teacherGiftHistory: Array.isArray(t.teacherGiftHistory) ? t.teacherGiftHistory : [],
          internal: internals.find((i) => i.teacherId === t._id) || null
        })),
        students: students.map((s) => ({
          _id: s._id,
          name: s.name,
          grade: s.grade || '',
          trialUsedCount: Number(s.trialUsedCount || 0),
          trialQuota: Number(s.trialQuota || 0), compTrialQuota: Number(s.compTrialQuota || 0), managementGiftQuota: Number(s.managementGiftQuota || 0),
          status: s.status || 'active', validUntil:s.validUntil||'', phone:s.phone||'', updatedAt:s.updatedAt||s.createdAt||''
        })),
        codes: realCodes,
        packages,
        adminInfo: { name: adminUser.name || '管理员', adminNo: adminUser.adminNo || adminUser._id },
        demoSummary: { users: allUsers.filter(isDemoRecord).length, teachers: allTeachers.filter(isDemoRecord).length, packages: allPackages.filter(isDemoRecord).length, bookings: allBookings.filter(isDemoRecord).length, inviteCodes: allCodes.filter(isDemoRecord).length },
        bookings: bookings.slice(0, 100),
        config: {
          ...(cfgRes.data || {}),
        }
      };
    }

    if (action === 'setTeacherLifecycle') {
      const { teacherId, lifecycleAction } = event;
      await db.runTransaction(async tx => {
        const { ref, teacher } = await assertTeacherInMode(tx, teacherId);
        if (lifecycleAction === 'delete') {
          const linkedBookings = await tx.collection('bookings').where({ teacherId }).limit(1).get();
          const linkedPackages = await tx.collection('packages').where({ teacherId }).limit(1).get();
          if ((linkedBookings && linkedBookings.data && linkedBookings.data.length) ||
              (linkedPackages && linkedPackages.data && linkedPackages.data.length)) {
            throw Error('该教师已有预约、课程或课时包记录，不能删除；可选择下架或作废合作');
          }
        }
        const patch = buildTeacherLifecycleUpdate(teacher, lifecycleAction, openid, nowIso, dataMode);
        await ref.update({ data: patch });
      });
      const messages = {
        down:'教师已下架，合作关系和历史记录保留，已暂停新派单',
        void:'教师合作已终止，历史课程和记录保留',
        restore:'教师已重新上架',
        delete:'误创建教师资料已软删除，数据库记录和操作历史保留'
      };
      return { ok:true, message:messages[lifecycleAction] || '教师状态已更新' };
    }

    if (action === 'setAccountAccess') {
      const targetUserId=String(event.userId||'').trim();
      const accessAction=String(event.accessAction||'');
      if(!targetUserId)return {ok:false,message:'缺少目标账号ID'};
      const result=await db.runTransaction(async tx=>{
        const userRef=tx.collection('users').doc(targetUserId);
        const userRes=await userRef.get();
        const user=userRes&&userRes.data;
        if(!user||!['student','teacher'].includes(user.role))throw Error('目标学员或教师账号不存在');
        if(!demoData.belongsToMode(user,dataMode))throw Error('目标账号不属于当前数据模式');
        let relatedId=targetUserId;
        if(user.role==='teacher'){
          if(!user.teacherId)throw Error('教师账号缺少教师档案关联');
          const teacherRes=await tx.collection('teachers').doc(user.teacherId).get();
          const teacher=teacherRes&&teacherRes.data;
          assertTeacherModeOwnership({teacher,owner:user},dataMode);
          relatedId=user.teacherId;
        }
        const [packageRes,bookingRes]=await Promise.all([
          getAllRows(tx,'packages',user.role==='student'?{studentId:relatedId}:{teacherId:relatedId}),
          getAllRows(tx,'bookings',user.role==='student'?{studentId:relatedId}:{teacherId:relatedId})
        ]);
        const plan=buildAccountAccessTransition({user,packages:packageRes.data||[],bookings:bookingRes.data||[],action:accessAction,validUntil:event.validUntil||'',by:openid,at:nowIso,mode:dataMode});
        await userRef.update({data:plan.userPatch});
        for(const item of plan.packageUpdates)await tx.collection('packages').doc(item.id).update({data:item.data});
        for(const item of plan.bookingUpdates)await tx.collection('bookings').doc(item.id).update({data:item.data});
        return {frozenPackages:plan.packageUpdates.length,cancelledBookings:plan.bookingUpdates.length,status:plan.userPatch.status,validUntil:plan.userPatch.validUntil||user.validUntil||''};
      });
      return {ok:true,...result,message:accessAction==='disable'?'账号已停用，剩余正课课时已冻结，未开始的预约已取消；已完成课程继续原流程。':'账号已恢复登录并续期，已冻结的剩余课时已恢复。'};
    }

    if (action === 'getTeacherPanelData') {
      const { teacherId } = event;
      if (!teacherId) return { ok:false, message:'缺少教师ID' };
      const mode = event.dataMode || 'real';
      if (mode !== 'real' && mode !== 'demo') return { ok:false, message:'invalid data mode: expected real or demo' };
      const [uRes,tRes,pRes,bRes,tiRes] = await Promise.all([
        getAllRows(db,'users'),
        getAllRows(db,'teachers'),
        getAllRows(db,'packages'),
        getAllRows(db,'bookings'),
        getAllRows(db,'teacher_internal')
      ]);
      const operational = demoData.filterDataForMode({
        users:uRes.data||[],
        teachers:tRes.data||[],
        packages:pRes.data||[],
        bookings:bRes.data||[],
        internals:tiRes.data||[]
      },mode);
      const teacher = operational.teachers.find(row => row._id === teacherId);
      if (!teacher) return { ok:false, message:'教师不存在或不属于当前数据模式' };
      const internal = operational.internals.find(row => row.teacherId === teacherId) || null;
      const students = operational.users.filter(row => row.role === 'student');
      return {
        ok:true,
        dataMode:mode,
        ...buildTeacherPanelData({
          teacher,internal,
          bookings:operational.bookings,
          packages:operational.packages,
          students,
          limit:30
        })
      };
    }

    if (action === 'getTeacherReceiptManagementData') {
      const teacherId=String(event.teacherId||'').trim();
      const mode=event.dataMode||dataMode;
      if(!teacherId)return {ok:false,message:'缺少教师ID'};
      if(mode!=='real'&&mode!=='demo')return {ok:false,message:'invalid data mode: expected real or demo'};
      const [uRes,tRes,pRes,bRes,vRes]=await Promise.all([
        getAllRows(db,'users'),getAllRows(db,'teachers'),getAllRows(db,'packages'),
        getAllRows(db,'bookings'),getAllRows(db,'lesson_log_versions')
      ]);
      const scoped=demoData.filterDataForMode({users:uRes.data||[],teachers:tRes.data||[],packages:pRes.data||[],bookings:bRes.data||[]},mode);
      const teacher=scoped.teachers.find(row=>row._id===teacherId);
      if(!teacher)return {ok:false,message:'教师不存在或不属于当前数据模式'};
      const bookings=scoped.bookings.filter(row=>row.teacherId===teacherId);
      const bookingIds=new Set(bookings.map(row=>row._id));
      const versions=filterLessonLogVersionsForMode(vRes.data||[],bookingIds,mode);
      const byBooking=new Map();
      for(const version of versions){const list=byBooking.get(version.bookingId)||[];list.push(version);byBooking.set(version.bookingId,list);}
      const rows=bookings.map(row=>({
        bookingId:row._id,studentId:row.studentId,studentName:row.studentName||'',subject:row.subject||'',
        type:row.type||'',status:row.status||'',scheduledAt:row.scheduledAt||'',submittedAt:row.submittedAt||'',
        reviewedAt:row.reviewedAt||'',releasedAt:row.releasedAt||'',confirmedAt:row.confirmedAt||'',
        lessonLog:row.lessonLog||null,lessonLogVersions:(byBooking.get(row._id)||[]).sort((a,b)=>Number(a.version||0)-Number(b.version||0)),
        operationHistory:Array.isArray(row.operationHistory)?row.operationHistory:[]
      })).sort((a,b)=>String(b.submittedAt||b.scheduledAt).localeCompare(String(a.submittedAt||a.scheduledAt)));
      return {ok:true,dataMode:mode,teacher:{_id:teacher._id,name:teacher.name||''},total:rows.length,
        pendingReceiptCount:rows.filter(row=>['pending_review','revision_required'].includes(row.status)).length,rows};
    }

    if (action === 'auditTeacher') {
      const { teacherId, auditStatus, internalGrade, internalScore, trialEvalNote } = event;
      await db.runTransaction(async tx => {
        const {ref:teacherRef,teacher} = await assertTeacherInMode(tx,teacherId);
        await teacherRef.update({
          data: {
            auditStatus,
            operationHistory: [...(teacher.operationHistory || []), {
              action: 'admin_audit_teacher', by: openid, at: nowIso, auditStatus, dataMode
            }],
            updatedAt: nowIso
          }
        });
        const tiRes = await tx.collection('teacher_internal').where({ teacherId }).limit(1).get();
        if (tiRes.data && tiRes.data[0]) {
          assertTeacherInternalInMode(tiRes.data[0],teacherId);
          await tx.collection('teacher_internal').doc(tiRes.data[0]._id).update({
            data: {
              internalGrade: internalGrade ?? tiRes.data[0].internalGrade,
              internalScore: Number(internalScore ?? tiRes.data[0].internalScore ?? 0),
              trialEvalNote: trialEvalNote ?? tiRes.data[0].trialEvalNote,
              updatedAt: nowIso
            }
          });
        }
      });
      return { ok: true, message: `已完成审核操作：${auditStatus}` };
    }

        if (action === 'recordViolation') {
      const { teacherId, violationType, memo } = event;
      const result = await db.runTransaction(async tx => {
        const {ref:teacherRef,teacher} = await assertTeacherInMode(tx,teacherId);
        const tiRes = await tx.collection('teacher_internal').where({ teacherId }).limit(1).get();
        const ti = tiRes.data && tiRes.data[0];
        if (ti) assertTeacherInternalInMode(ti,teacherId);
        const existingVios = (ti && ti.violations) || [];
        let penalty = '';
        const patchTeacher = {};
        let internalMemo = (ti && ti.internalMemo) || (ti && ti.settlementMemo) || '';

        if (violationType === 'trial_no_show') {
          const trialCount = existingVios.filter((v) => v.type === 'trial_no_show').length;
          if (trialCount === 0) {
            penalty = '首次试课放鸽子：警告降级并暂停派单7–14天';
            patchTeacher.dispatchPaused = true;
          } else {
            penalty = '二次试课放鸽子：下架拉黑';
            patchTeacher.isBlacklisted = true;
            patchTeacher.dispatchPaused = true;
          }
        } else if (violationType === 'formal_no_show') {
          penalty = '正课放鸽子致使退课：直接下架拉黑并生成内部异常处理备忘';
          patchTeacher.isBlacklisted = true;
          patchTeacher.dispatchPaused = true;
          internalMemo = `[${nowIso.slice(0, 10)}] 正课放鸽子触发下架拉黑，需核查课程与订单记录。${memo || ''}`;
        }

        const newVio = {
          id: `vio_${Date.now()}`, dataMode,
          type: violationType,
          date: nowIso.slice(0, 10),
          penalty,
          memo: memo || ''
        };
        await teacherRef.update({
          data: {
            ...patchTeacher,
            operationHistory: [...(teacher.operationHistory || []), {
              action: 'admin_record_violation', by: openid, at: nowIso, violation: newVio, dataMode
            }],
            updatedAt: nowIso
          }
        });
        if (ti) {
          await tx.collection('teacher_internal').doc(ti._id).update({
            data: {
              violations: [...existingVios, newVio],
              internalMemo,
              updatedAt: nowIso
            }
          });
        }
        return { penalty };
      });
      return { ok: true, message: result.penalty };
    }

        if (action === 'generateInviteCode') {
      const { role, presetName, presetGrade, presetTrialQuota, note } = event;
      const validUntil=String(event.validUntil||'').trim();
      const expiry=Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(validUntil)?validUntil+'T23:59:59.999+08:00':validUntil);
      if(!Number.isFinite(expiry)||expiry<=now.getTime())return {ok:false,message:'请设置有效的未来邀请码截止日期'};
      const initialTrialQuota = role === 'student' ? Number(presetTrialQuota ?? 1) : 0;
      if(!['student','teacher'].includes(role))return {ok:false,message:'邀请码仅支持学员或教师身份'};
      if (role === 'student' && (!Number.isInteger(initialTrialQuota) || initialTrialQuota < 1 || initialTrialQuota > 6)) return { ok:false, message:'学员邀请码初始试课次数须为1至6次' };
      const prefix = role === 'teacher' ? 'TCH' : 'STU';
      const code = makeCode(prefix);
      const doc = { isDemo: false, dataOrigin: 'real',
        code,
        role: role === 'teacher' ? 'teacher' : 'student',
        status: 'unused',
        validUntil,
        presetName: presetName || '',
        presetGrade: presetGrade || '',
        presetTrialQuota: initialTrialQuota,
        note: note || '',
        usedByOpenid: '',
        usedAt: '',
        createdBy: openid,
        operationHistory: [{ action: 'admin_generate_invite_code', by: openid, at: nowIso, role: role === 'teacher' ? 'teacher' : 'student' }],
        createdAt: nowIso
      };
      await db.collection('invite_codes').add({ data: doc });
      return { ok: true, code, message: `已生成一次性邀请码：${code}` };
    }

    if (action === 'reissueInviteCode') {
      const codeId=String(event.codeId||'').trim();
      if(!codeId)return {ok:false,message:'缺少原邀请码ID'};
      const result=await db.runTransaction(async tx=>{
        const oldRef=tx.collection('invite_codes').doc(codeId);
        const oldRes=await oldRef.get();
        const old=oldRes&&oldRes.data;
        if(!old||!demoData.belongsToMode(old,dataMode)||old.status!=='unused')throw Error('仅当前数据模式下尚未使用的邀请码可以作废重发');
        const validUntil=String(event.validUntil||old.validUntil||'').trim();
        const expiry=Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(validUntil)?validUntil+'T23:59:59.999+08:00':validUntil);
        if(!Number.isFinite(expiry)||expiry<=now.getTime())throw Error('请设置有效的未来邀请码截止日期');
        const prefix=old.role==='teacher'?'TCH':'STU';
        const code=makeCode(prefix);
        await oldRef.update({data:{status:'revoked',revokedAt:nowIso,revokedBy:openid,operationHistory:[...(Array.isArray(old.operationHistory)?old.operationHistory:[]),{action:'admin_revoke_invite_code',by:openid,at:nowIso,dataMode}]}});
        const newCode={...old,_id:undefined,code,status:'unused',validUntil,usedByOpenid:'',usedAt:'',createdBy:openid,createdAt:nowIso,reissuedFrom:codeId,
          operationHistory:[{action:'admin_reissue_invite_code',by:openid,at:nowIso,dataMode,reissuedFrom:codeId}]};
        delete newCode._id;
        const added=await tx.collection('invite_codes').add({data:newCode});
        return {code,codeId:added._id,validUntil};
      });
      return {ok:true,...result,message:'旧邀请码已作废，新邀请码已生成并复制'};
    }

    if (action === 'adjustStudentQuota') {
      const studentId = event.studentId;
      const delta = Number(event.trialQuotaDelta ?? 1);
      const requestId = String(event.requestId || '').trim();
      if (!Number.isInteger(delta) || delta < 1 || delta > 6) return { ok: false, message: '每次增加次数须为1至6的整数' };
      if (requestId && !/^[A-Za-z0-9_-]{8,100}$/.test(requestId)) return { ok:false,message:'发放请求标识无效' };
      const result = await db.runTransaction(async tx => {
        const {ref,student:s} = await assertStudentInMode(tx,studentId);
        const history = Array.isArray(s.trialQuotaHistory)?s.trialQuotaHistory:[];
        const prior = requestId && history.find(item=>item&&item.requestId===requestId);
        if(prior){
          if(Number(prior.delta)!==delta)throw Error('请求标识已被占用');
          const used=Number(s.trialUsedCount||0),remaining=Number(s.trialQuota||0);
          return {used,remaining,total:used+remaining,alreadyApplied:true};
        }
        const used = Number(s.trialUsedCount || 0);
        const current = Number(s.trialQuota || 0);
        const next = current + delta;
        if (used + next > 6) throw Error('试课总次数最多6次，当前已用' + used + '次，剩余' + current + '次');
        await ref.update({ data: {
          trialQuota: next,
          trialQuotaUpdatedAt: nowIso,
          trialQuotaHistory: [...history.slice(-49), {
            action: 'admin_adjust_trial_quota',
            dataMode,
            delta,
            before: current,
            after: next,
            used,
            by: openid,
            at: nowIso,
            ...(requestId?{requestId}:{})
          }],
          updatedAt: nowIso
        } });
        return { used, remaining: next, total: used + next,alreadyApplied:false };
      });
      return { ok: true, ...result, message: result.alreadyApplied?'该次试课额度已增加，无需重复操作':'试课次数已增加，当前已用' + result.used + '次，剩余' + result.remaining + '次' };
    }

    if (action === 'adjustCompTrialQuota') {
      const studentId = String(event.studentId || '').trim();
      const delta = Number(event.delta ?? 1);
      const requestId = String(event.requestId || '').trim();
      if (!studentId) return { ok: false, message: '请选择需要发放补偿试课的学员' };
      if (!Number.isInteger(delta) || delta < 1 || delta > 6) return { ok: false, message: '每次补偿试课发放次数须为1至6次的整数' };
      if (!/^[A-Za-z0-9_-]{8,100}$/.test(requestId)) return { ok: false, message: '缺少有效发放请求标识，请重试' };
      const result = await db.runTransaction(async tx => {
        const ref = tx.collection('users').doc(studentId);
        const res = await ref.get();
        const student = res.data;
        if (!student || student.role !== 'student' || !demoData.belongsToMode(student, dataMode)) {
          throw Error('学员不存在或不属于当前数据模式，已拒绝发放');
        }
        const history = Array.isArray(student.compTrialQuotaHistory) ? student.compTrialQuotaHistory : [];
        const prior = history.find(item => item && item.requestId === requestId);
        if (prior) {
          if (Number(prior.delta) !== delta) throw Error('请求标识已被占用');
          return { before: Number(prior.before), after: Number(prior.after), alreadyApplied: true };
        }
        const before = Number(student.compTrialQuota || 0);
        const after = before + delta;
        await ref.update({ data: {
          compTrialQuota: after,
          compTrialQuotaUpdatedAt: nowIso,
          compTrialQuotaHistory: [...history.slice(-49), {
            action: 'admin_grant_comp_trial_quota',
            delta,
            before,
            after,
            by: adminUser._id,
            at: nowIso,
            requestId,
            dataMode
          }],
          updatedAt: nowIso
        } });
        return { before, after, alreadyApplied: false };
      });
      return {
        ok: true,
        ...result,
        message: result.alreadyApplied ? '该次补偿试课额度已发放，无需重复操作' : '补偿试课额度已发放'
      };
    }

    if (action === 'adjustTeacherGiftQuota' || action === 'adjustManagementGiftQuota') {
      const teacherMode = action === 'adjustTeacherGiftQuota';
      const id = teacherMode ? event.teacherId : event.studentId;
      const delta = Number(event.delta);
      if (!Number.isInteger(delta) || delta < 1 || delta > 200) return { ok:false, message:'额度增量须为1至200的整数' };
      const requestId = teacherMode ? String(event.requestId || '').trim() : '';
      if (teacherMode && !/^[A-Za-z0-9_-]{8,100}$/.test(requestId)) return { ok:false, message:'缺少有效发放请求标识，请重试' };
      const result = await db.runTransaction(async tx => {
        let ref,u;
        if (teacherMode) {
          const selected=await assertTeacherInMode(tx,id);
          ref=selected.ref;u=selected.teacher;
        } else {
          const selected=await assertStudentInMode(tx,id);
          ref=selected.ref;u=selected.student;
        }
        const field = teacherMode ? 'teacherGiftQuota' : 'managementGiftQuota';
        const historyField = teacherMode ? 'teacherGiftHistory' : 'managementGiftHistory';
        const history = Array.isArray(u[historyField]) ? u[historyField] : [];
        if (teacherMode) {
          const prior = history.find(item => item && item.requestId === requestId);
          if (prior) {
            if (Number(prior.delta) !== delta) throw Error('请求标识已被占用');
            return { before: Number(prior.before), after: Number(prior.after), alreadyApplied: true };
          }
        }
        const before = Number(u[field] || 0), after = before + delta;
        const entry = { action:'grant', dataMode, delta, before, after, by:openid, at:nowIso, reason:String(event.reason||'管理员发放').slice(0,200) };
        if (teacherMode) entry.requestId = requestId;
        await ref.update({ data:{ [field]:after, [historyField]:[...history.slice(-49), entry], updatedAt:nowIso } });
        return { before, after, alreadyApplied:false };
      });
      return { ok:true, ...result, message:result.alreadyApplied?'该次赠课额度已发放，无需重复操作':'赠课额度已发放' };
    }
    if (action === 'correctCompletedLesson') {
      await assertBookingInMode(event.bookingId);
      const result = await lessonFlow.correctCompleted(event.bookingId,event.correctedLessonLog,event.reason,adminUser._id,nowIso,dataMode);
      return {ok:true,...result,message:'原记录已冲正并创建更正记录'};
    }
    if (action === 'resetUserBinding') {
      const { userId } = event;
      if (!userId) return { ok: false, message: '缺少用户ID' };
      await db.runTransaction(async tx => {
        const ref = tx.collection('users').doc(userId);
        const userRes = await ref.get();
        const target = userRes.data;
        if (!target || !isExplicitRealRecord(target) || target.role === 'admin') {
          throw Error('目标账号不存在、属于示例数据或不允许重置管理员绑定');
        }
        if (target.role === 'student') {
          assertOperationalStudent(target);
        } else if (target.role === 'teacher') {
          const teacherRes = await tx.collection('teachers').where({ userId }).limit(1).get();
          const teacher = teacherRes.data && teacherRes.data[0];
          assertOperationalTeacher(teacher, target);
        } else {
          throw Error('仅支持重置真实学员或教师账号绑定');
        }
        await ref.update({
          data: {
            _openid: `RESET_${Date.now()}_${userId}`,
            status: 'unbound',
            operationHistory: [...(target.operationHistory || []), {
              action: 'admin_reset_user_binding', by: openid, at: nowIso,
              role: target.role, previousStatus: target.status || ''
            }],
            updatedAt: nowIso
          }
        });
      });
      return { ok: true, message: '已重置该用户微信绑定' };
    }

     if (action === 'assignOrRenewPackage') {
      const { packageId, studentId, teacherId, subject, addLessons, lessons } = event;
      const rawQty = lessons !== undefined && lessons !== null && lessons !== '' ? lessons : addLessons;
      const qty = Number(rawQty);
      if (!Number.isInteger(qty) || qty < 1 || qty > 200) return {ok:false,message:'课时数须为 1 至 200 的正整数'};
      if (packageId) {
        await db.runTransaction(async tx => {
          const { ref, pkg } = await assertPackageInMode(tx, packageId);
          const selectedStudent=await assertStudentInMode(tx,pkg.studentId);
          assertPackageCanReceiveRenewal(pkg,selectedStudent.student);
          const totalBefore=Number(pkg.totalLessons||0),remainingBefore=Number(pkg.remainingLessons||0);
          const totalAfter=totalBefore+qty,remainingAfter=remainingBefore+qty;
          await ref.update({data:{
            totalLessons:totalAfter,
            remainingLessons:remainingAfter,
            operationHistory:[...(pkg.operationHistory||[]),{
              action:'admin_renew',by:openid,at:nowIso,delta:qty,
              totalBefore,totalAfter,remainingBefore,remainingAfter,dataMode
            }],
            updatedAt:nowIso
          }});
        });
        return {ok:true,message:`已续课 ${qty} 节`};
      }
      await db.runTransaction(async tx => {
        const sRes=await tx.collection('users').doc(studentId).get();
        const tRes=await tx.collection('teachers').doc(teacherId).get();
        const student=sRes&&sRes.data,teacher=tRes&&tRes.data;
        if(!student||student.role!=='student'||!demoData.belongsToMode(student,dataMode)) {
          throw Error('所选学员不存在或不属于当前数据模式');
        }
        if(student.status==='disabled'||student.status==='deleted')throw Error('学员账号已停用，不能新建正课课时包');
        if(!teacher||!teacher.userId||!demoData.belongsToMode(teacher,dataMode)) {
          throw Error('所选教师不存在或不属于当前数据模式');
        }
        const ownerRes=await tx.collection('users').doc(teacher.userId).get();
        const owner=ownerRes&&ownerRes.data;
        if(!owner||owner.role!=='teacher'||owner.teacherId!==teacher._id||!demoData.belongsToMode(owner,dataMode)) {
          throw Error('教师账号关联不匹配或不属于当前数据模式');
        }
        const normalizedSubject=String(subject||'数学').trim();
        const existingPackages=await tx.collection('packages').where({studentId,teacherId,subject:normalizedSubject,status:'active'}).limit(100).get();
        assertNoActivePackageDuplicate(existingPackages.data||[],{studentId,teacherId,subject:normalizedSubject,mode:dataMode,belongsToMode:demoData.belongsToMode});
        await tx.collection('packages').add({data:{
          ...(dataMode==='demo'?{isDemo:true,dataOrigin:'demo'}:{isDemo:false,dataOrigin:'real'}),
          studentId,studentName:student.name,teacherId,teacherName:teacher.name,
          subject:normalizedSubject,totalLessons:qty,usedLessons:0,pendingLessons:0,
          noShowLessons:0,voidedLessons:0,remainingLessons:qty,status:'active',
          closeRequestedAt:'',closedAt:'',
          operationHistory:[{action:'admin_assign',by:openid,at:nowIso,delta:qty,totalBefore:0,totalAfter:qty,remainingBefore:0,remainingAfter:qty,usedBefore:0,usedAfter:0,dataMode}],
          createdAt:nowIso,updatedAt:nowIso
        }});
      });
      return {ok:true,message:`已分配新正课课时包（${qty} 节）`};
    }

    if (action === 'confirmClosePackage') {
      const { packageId } = event;
      await db.runTransaction(async tx => {
        const { ref, pkg } = await assertPackageInMode(tx, packageId);
        if (pkg.status !== 'pending_close') throw Error('该课时包不在待确认结单状态');
        if (Number(pkg.remainingLessons || 0) !== 0 || Number(pkg.pendingLessons || 0) !== 0) {
          throw Error('课时包仍有剩余课时或待确认课程，不能结单');
        }
        await ref.update({data:{
          status:'closed',
          closedAt:nowIso,
          operationHistory:[...(pkg.operationHistory||[]),{action:'admin_confirm_close',by:openid,at:nowIso,dataMode}],
          updatedAt:nowIso
        }});
      });
      return { ok: true, message: '已确认结单' };
    }

    if (action === 'voidPackageRemainingLessons') {
      const { packageId } = event;
      await db.runTransaction(async tx => {
        const { ref, pkg } = await assertPackageInMode(tx, packageId);
        const patch = buildVoidRemainingUpdate(pkg, openid, nowIso, dataMode);
        await ref.update({ data: patch });
      });
      return { ok: true, message: '已作废课时包中的剩余课时，原记录和操作记录均已保留' };
    }

    if (action === 'adjustPackageRemainingLessons') {
      const { packageId, remainingLessons } = event;
      await db.runTransaction(async tx => {
        const { ref, pkg } = await assertPackageInMode(tx, packageId);
        const patch = buildAdjustRemainingUpdate(pkg, remainingLessons, openid, nowIso, dataMode);
        await ref.update({ data: patch });
      });
      return { ok: true, message: '剩余课时数量已调整，并已记录调整前后数量' };
    }

    if (action === 'deleteMiscreatedStudent') {
      const { studentId } = event;
      if (!studentId) throw new Error('缺少学员ID');
      await db.runTransaction(async tx => {
        const studentRef=tx.collection('users').doc(studentId);
        const studentRes=await studentRef.get();
        const student=studentRes&&studentRes.data;
        const [bookingRes,packageRes]=await Promise.all([
          tx.collection('bookings').where({studentId}).limit(1).get(),
          tx.collection('packages').where({studentId}).limit(1).get()
        ]);
        assertMiscreatedStudentDeletable({
          student,bookings:bookingRes.data||[],packages:packageRes.data||[],mode:dataMode
        });
        await studentRef.update({data:{
          status:'deleted',deletedAt:nowIso,deletedBy:adminUser._id,
          operationHistory:[...(student.operationHistory||[]),{
            action:'admin_soft_delete_miscreated_student',by:adminUser._id,at:nowIso,
            fromStatus:student.status||'active',toStatus:'deleted',dataMode
          }],
          updatedAt:nowIso
        }});
      });
      return {ok:true,message:'误创建学员已从业务列表移除，数据库保留原记录和操作历史'};
    }

    if (action === 'deleteMiscreatedBooking') {
      const { bookingId } = event;
      if (!bookingId) throw new Error('缺少预约/课程记录ID');
      await db.runTransaction(async tx => {
        const bookingRef=tx.collection('bookings').doc(bookingId);
        const bookingRes=await bookingRef.get();
        const booking=bookingRes&&bookingRes.data;
        if(!booking)throw new Error('预约/课程记录不存在');
        const studentRef=tx.collection('users').doc(booking.studentId);
        const teacherRef=tx.collection('teachers').doc(booking.teacherId);
        const [studentRes,teacherRes,versionRes]=await Promise.all([
          studentRef.get(),teacherRef.get(),
          tx.collection('lesson_log_versions').where({bookingId}).limit(1).get()
        ]);
        const student=studentRes&&studentRes.data;
        const teacher=teacherRes&&teacherRes.data;
        const ownerRes=teacher&&teacher.userId?await tx.collection('users').doc(teacher.userId).get():{data:null};
        const teacherOwner=ownerRes&&ownerRes.data;
        let pkg=null;
        let packageRef=null;
        if(booking.packageId){
          packageRef=tx.collection('packages').doc(booking.packageId);
          const packageRes=await packageRef.get();
          pkg=packageRes&&packageRes.data;
        }
        const eligibility=assertMiscreatedBookingDeletable({
          booking,student,teacher,teacherOwner,pkg,versions:versionRes.data||[],mode:dataMode
        });
        if(eligibility.restoreEntitlement==='formal'){
          const remainingBefore=Number(pkg.remainingLessons||0);
          const pendingBefore=Number(pkg.pendingLessons||0);
          await packageRef.update({data:{
            remainingLessons:remainingBefore+1,pendingLessons:pendingBefore-1,
            operationHistory:[...(pkg.operationHistory||[]),{
              action:'admin_delete_miscreated_booking_refund',by:adminUser._id,at:nowIso,
              bookingId,remainingBefore,remainingAfter:remainingBefore+1,
              pendingBefore,pendingAfter:pendingBefore-1,dataMode
            }],
            updatedAt:nowIso
          }});
        }else if(eligibility.restoreEntitlement==='trial'){
          const before=Number(student.trialQuota||0),after=before+1;
          const usedBefore=Number(student.trialUsedCount||0),usedAfter=usedBefore-1;
          await studentRef.update({data:{
            trialQuota:after,trialUsedCount:usedAfter,
            trialQuotaHistory:[...(student.trialQuotaHistory||[]).slice(-49),{
              action:'admin_delete_miscreated_booking_refund',delta:1,before,after,
              usedBefore,usedAfter,bookingId,by:adminUser._id,at:nowIso,dataMode
            }],
            updatedAt:nowIso
          }});
        }else if(eligibility.restoreEntitlement==='comp_trial'){
          const before=Number(student.compTrialQuota||0),after=before+1;
          await studentRef.update({data:{
            compTrialQuota:after,
            compTrialQuotaHistory:[...(student.compTrialQuotaHistory||[]).slice(-49),{
              action:'admin_delete_miscreated_booking_refund',delta:1,before,after,
              bookingId,by:adminUser._id,at:nowIso,dataMode
            }],
            updatedAt:nowIso
          }});
        }else if(eligibility.restoreEntitlement==='management_gift'){
          const before=Number(student.managementGiftQuota||0),after=before+1;
          await studentRef.update({data:{
            managementGiftQuota:after,
            managementGiftHistory:[...(student.managementGiftHistory||[]).slice(-49),{
              action:'admin_delete_miscreated_booking_refund',delta:1,before,after,
              bookingId,by:adminUser._id,at:nowIso,dataMode
            }],
            updatedAt:nowIso
          }});
        }
        await bookingRef.update({data:{
          status:'deleted',deletedAt:nowIso,deletedBy:adminUser._id,
          operationHistory:[...(booking.operationHistory||[]),{
            action:'admin_delete_miscreated_booking',by:adminUser._id,at:nowIso,
            fromStatus:booking.status,toStatus:'deleted',
            restoredEntitlement:eligibility.restoreEntitlement,dataMode
          }],
          updatedAt:nowIso
        }});
      });
      return {ok:true,message:'误创建预约/课程记录已从业务列表移除；必要课时/权益已按原账目恢复，数据库保留原记录和操作历史'};
    }

    if (action === 'deletePackage') {
      const { packageId } = event;
      await db.runTransaction(async tx => {
        const { ref, pkg } = await assertPackageInMode(tx, packageId);
        const linkedBookings = await tx.collection('bookings').where({ packageId }).limit(1).get();
        if (linkedBookings && Array.isArray(linkedBookings.data) && linkedBookings.data.length) {
          throw Error('该课时包已有课程记录关联，不能删除；可使用作废剩余课时操作');
        }
        const patch = buildSoftDeleteUpdate(pkg, openid, nowIso, dataMode);
        await ref.update({ data: patch });
      });
      return { ok: true, message: '误创建课时包已从业务列表移除，数据库保留记录和操作历史' };
    }

    if (action === 'listLessonBookings') {
      const [bRes, uRes, tRes, pRes] = await Promise.all([
        getAllRows(db, 'bookings'), getAllRows(db, 'users'), getAllRows(db, 'teachers'), getAllRows(db, 'packages')
      ]);
      const operational = demoData.filterDataForMode({
        users: uRes.data || [],
        teachers: tRes.data || [],
        packages: pRes.data || [],
        bookings: bRes.data || []
      }, event.dataMode || 'real');
      const bookings = operational.bookings.sort((a, b) =>
        new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime()
      );
      return { ok: true, bookings };
    }
    if (action === 'listLessonLogVersions') {
      await assertBookingInMode(event.bookingId);
      const res = await getAllRows(db, 'lesson_log_versions', { bookingId: event.bookingId });
      const versions = (res.data || []).filter(row => demoData.belongsToMode(row, dataMode));
      return { ok: true, versions: versions.sort((a, b) => Number(b.version) - Number(a.version)) };
    }
    if (action === 'reviewLessonLog') {
      const { bookingId, decision, reason } = event;
      await assertBookingInMode(bookingId);
      const result = await lessonFlow.review(bookingId, decision, reason, (await requireAdmin(openid))._id, nowIso, dataMode);
      return { ok: true, ...result, message: result.autoReleased ? '审核已超过24小时，系统自动放行，家长有48小时确认' : (decision === 'approve' ? '已放行，家长有48小时确认' : '已驳回，等待教师修改') };
    }
    if (action === 'recallLessonLog') {
      await assertBookingInMode(event.bookingId);
      await lessonFlow.recall(event.bookingId, event.reason, (await requireAdmin(openid))._id, nowIso, dataMode);
      return { ok: true, message: '已追回，重新进入审核流程' };
    }
    if (action === 'voidLessonLog') {
      await assertBookingInMode(event.bookingId);
      await lessonFlow.voidLesson(event.bookingId, event.reason, (await requireAdmin(openid))._id, nowIso, event.restoreFormalCredit, dataMode);
      return { ok: true, message: '回执已作废' };
    }
    if (action === 'forceConfirmBookingLegacyDisabled') {
      return { ok: false, message: '旧版代确认入口已停用' };
      const { bookingId } = event;
      const bRes = await db.collection('bookings').doc(bookingId).get();
      const b = bRes.data;
      if (!b || b.status !== 'pending_confirm') {
        return { ok: false, message: '该订单不在待确认消课状态' };
      }
      await db.collection('bookings').doc(bookingId).update({
        data: { status: 'completed', confirmedAt: nowIso, updatedAt: nowIso }
      });
      if (b.type === 'formal' && b.packageId) {
        await db.collection('packages').doc(b.packageId).update({
          data: { pendingLessons: _.inc(-1), usedLessons: _.inc(1), updatedAt: nowIso }
        });
      }
      return { ok: true, message: '已代确认消课并更新课时包' };
    }

    if (action === 'updateConfig') {
      const { wecomInviteText, wecomQrUrl, wecomQrTip } = event;
      await db.collection('app_config').doc('global_config').update({
        data: {
          wecomInviteText: wecomInviteText || '',
          wecomQrUrl: wecomQrUrl || '',
          wecomQrTip: wecomQrTip || '',
          updatedAt: nowIso
        }
      });
      return { ok: true, message: '企微邀请配置已保存' };
    }

    if (action === 'exportXlsx') {
      const { teacherId, studentId, startDate, endDate, subject, lessonTag, status } = event;
      const [bookingsRes, usersRes, teachersRes, packagesRes] = await Promise.all([
        getAllRows(db, 'bookings'), getAllRows(db, 'users'), getAllRows(db, 'teachers'), getAllRows(db, 'packages')
      ]);
      const operational = demoData.filterDataForMode({
        users: usersRes.data || [],
        teachers: teachersRes.data || [],
        packages: packagesRes.data || [],
        bookings: bookingsRes.data || []
      }, event.dataMode || 'real');
      let list = operational.bookings;
      if (teacherId) list = list.filter(row => row.teacherId === teacherId);
      if (studentId) list = list.filter(row => row.studentId === studentId);
      if (startDate || endDate) list = list.filter(row => withinRange(row.scheduledAt || row.createdAt, startDate, endDate));
      if (subject) list = list.filter(row => row.subject === subject);
      if (lessonTag) list = list.filter(row => (row.lessonTag || row.type) === lessonTag);
      if (status) list = list.filter(row => row.status === status);

      const XLSX = require('xlsx');
      const buffer = createWorkbookBuffer(list, XLSX);
      const datePart = now.toISOString().slice(0, 10).replace(/-/g, '');
      const fileName = `青伴课堂课程记录_${datePart}.xlsx`;
      const uploaded = await cloud.uploadFile({
        cloudPath: `course-exports/${Date.now()}-${fileName}`,
        fileContent: buffer
      });
      return { ok: true, fileID: uploaded.fileID, fileName, count: list.length };
    }

    if (action === 'exportCsv') {
      const { teacherId, studentId, startDate, endDate, subject, lessonTag, status } = event;
      const [bRes, uRes, tRes, pRes] = await Promise.all([
        getAllRows(db, 'bookings'), getAllRows(db, 'users'), getAllRows(db, 'teachers'), getAllRows(db, 'packages')
      ]);
      const operational = demoData.filterDataForMode({
        users: uRes.data || [],
        teachers: tRes.data || [],
        packages: pRes.data || [],
        bookings: bRes.data || []
      }, event.dataMode || 'real');
      let list = operational.bookings;
      if (teacherId) list = list.filter((b) => b.teacherId === teacherId);
      if (studentId) list = list.filter((b) => b.studentId === studentId);
      if (startDate || endDate) list = list.filter((b) => withinRange(b.scheduledAt || b.createdAt, startDate, endDate));
      if (subject) list = list.filter(b => b.subject === subject);
      if (lessonTag) list = list.filter(b => (b.lessonTag || b.type) === lessonTag);
      if (status) list = list.filter(b => b.status === status);

      const header = ['订单ID', '类型', '课程标签', '状态', '学员', '老师', '科目', '上课时间', '时长(h)', '课时包ID', '回放链接'];
      const rows = list.map((b) => [
        b._id,
        b.type,
        b.lessonTag || b.type,
        b.status,
        b.studentName || '',
        b.teacherName || '',
        b.subject || '',
        b.scheduledAt || '',
        b.durationHours || 1,
        b.packageId || '',
        (b.lessonLog && b.lessonLog.replayLink) || ''
      ].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','));

      return { ok: true, csv: [header.join(','), ...rows].join(String.fromCharCode(10)), count: list.length };
    }

    return { ok: false, message: '未知 admin 操作' };
  } catch (err) {
    console.error('[admin] error', err);
    return { ok: false, message: err.message || '服务异常' };
  }
};
