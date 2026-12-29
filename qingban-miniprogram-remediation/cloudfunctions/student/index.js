const cloud = require('wx-server-sdk');
const lessonFlow = require("./lessonFlow");
const { sanitizeTeacher } = require('./teacherProfileSerializer');
const { isRecordForMode, filterStudentOperationalPackages, filterStudentOperationalBookings, resolveStudentPreviewAccess, filterStudentDataForMode, filterPublicTeachersForMode } = require('./dataIsolation');
const { getReplayWindow } = require('./replayAccess');
const { buildMyTeachers, addSelectedTeacherId, removeSelectedTeacherId, toggleFavoriteTeacherId } = require('./myTeachers');
const { buildComplaintRecord } = require('./complaintFlow');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;

const TRIAL_CAP = 6;
const CANCEL_THRESHOLD_HOURS = 2;

function isDemoRecord(row) {
  if (!row || row.isDemo === false || row.dataOrigin === 'real') return false;
  return row.isDemo === true || row.isExample === true || row.isTest === true || row.dataOrigin === 'demo';
}

async function requireStudent(openid, previewStudentId, dataMode) {
  if (!openid) throw new Error('未获取到微信身份信息，请重新进入小程序后再试');
  const res = await db.collection('users').where({ _openid: openid }).limit(1).get();
  const user = res.data && res.data[0];
  if (!user || !isRecordForMode(user, 'real') || (user.role !== 'student' && user.role !== 'admin')) {
    throw new Error('无权限：示例账号不可进入真实学员业务流程');
  }
  if (user.role === 'admin') {
    if (!previewStudentId) throw new Error('请先在管理总览选择要预览的学员');
    const targetRes = await db.collection('users').doc(previewStudentId).get();
    const target = targetRes.data;
    const previewAccess = resolveStudentPreviewAccess({ adminUser: user, targetStudent: target, dataMode });
    return { user: target, isPreviewAdmin: true, previewMode: previewAccess.mode, canWritePreview: previewAccess.canWrite };
  }
  return { user, isPreviewAdmin: false, previewMode: 'real', canWritePreview: false };
}

function isPublicTeacher(t) {
  if (!t || !isRecordForMode(t, 'real') || t.isAdmin) return false;
  if (!t.userId) return false;
  return db.collection('users').doc(t.userId).get().then(result => {
    const owner = result.data;
    return Boolean(owner && isRecordForMode(owner, 'real') && owner.role === 'teacher' && owner.teacherId === t._id);
  }).catch(() => false);
}
async function assertRealStudent(tx, studentId) {
  const result = await tx.collection('users').doc(studentId).get();
  const student = result.data;
  if (!student || student.role !== 'student' || !isRecordForMode(student, 'real')) {
    throw Error('学员不存在或未明确归属真实数据，已停止操作');
  }
  return student;
}

async function assertRealTeacher(tx, teacherId) {
  const result = await tx.collection('teachers').doc(teacherId).get();
  const teacher = result.data;
  if (!teacher || !teacher.userId || !isRecordForMode(teacher, 'real')) {
    throw Error('教师档案不存在或未明确归属真实数据，已停止操作');
  }
  const ownerResult = await tx.collection('users').doc(teacher.userId).get();
  const owner = ownerResult.data;
  if (!owner || owner.role !== 'teacher' || owner.teacherId !== teacher._id || !isRecordForMode(owner, 'real')) {
    throw Error('教师账号关联不匹配或未明确归属真实数据，已停止操作');
  }
  return teacher;
}

function getModeMarker(mode) {
  return mode === 'demo'
    ? { isDemo: true, dataOrigin: 'demo' }
    : { isDemo: false, dataOrigin: 'real' };
}

async function assertStudentForMode(tx, studentId, mode) {
  const result = await tx.collection('users').doc(studentId).get();
  const student = result.data;
  if (!student || student.role !== 'student' || student.status === 'deleted' || !isRecordForMode(student, mode)) {
    throw Error('学员不存在、数据模式不匹配或账号类型不正确，已停止操作');
  }
  return student;
}

async function assertTeacherForMode(tx, teacherId, mode, expectedOwnerId) {
  const result = await tx.collection('teachers').doc(teacherId).get();
  const teacher = result.data;
  if (!teacher || !teacher.userId || !isRecordForMode(teacher, mode) ||
      (expectedOwnerId && teacher.userId !== expectedOwnerId)) {
    throw Error('教师档案不存在、数据模式不匹配或归属不一致，已停止操作');
  }
  const ownerResult = await tx.collection('users').doc(teacher.userId).get();
  const owner = ownerResult.data;
  if (!owner || owner.role !== 'teacher' || owner.teacherId !== teacher._id || !isRecordForMode(owner, mode)) {
    throw Error('教师账号关联不匹配或数据模式不匹配，已停止操作');
  }
  return teacher;
}

async function assertPublicTeacherForMode(tx, teacherId, mode) {
  const teacher = await assertTeacherForMode(tx, teacherId, mode);
  const ownerRes=await tx.collection('users').doc(teacher.userId).get();
  const owner=ownerRes&&ownerRes.data;
  const expiry=owner&&owner.validUntil?Date.parse(/^\\d{4}-\\d{2}-\\d{2}$/.test(String(owner.validUntil))?String(owner.validUntil)+'T23:59:59.999+08:00':String(owner.validUntil)):null;
  const accountUnavailable=!owner||['disabled','expired','deleted'].includes(owner.status)||(Number.isFinite(expiry)&&expiry<=Date.now());
  if (accountUnavailable || teacher.status === 'deleted' || teacher.status === 'voided' || teacher.status === 'off' || teacher.isListed === false || teacher.auditStatus !== 'approved' || teacher.isBlacklisted || teacher.dispatchPaused) {
    throw Error('该老师当前不可接课');
  }
  return teacher;
}
async function getAllRows(query, pageSize = 100) {
  const rows = [];
  let offset = 0;
  while (true) {
    const res = await query.skip(offset).limit(pageSize).get();
    const batch = res.data || [];
    rows.push(...batch);
    if (batch.length < pageSize) break;
    offset += batch.length;
  }
  return rows;
}
exports.main = async (event) => {
  const { action } = event || {};
  const openid = cloud.getWXContext().OPENID;
  const now = new Date();
  const nowIso = now.toISOString();

  try {
    const { user: student, isPreviewAdmin, previewMode, canWritePreview } = await requireStudent(openid, event.previewStudentId, event.dataMode);
    const accountExpiry=student&&student.validUntil?Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(String(student.validUntil))?String(student.validUntil)+'T23:59:59.999+08:00':String(student.validUntil)):null;
    const accountBlocked=!isPreviewAdmin&&Boolean(student&&(student.status==='disabled'||student.status==='expired'||(Number.isFinite(accountExpiry)&&accountExpiry<=now.getTime())));
    if(accountBlocked&&action==='createBooking')return {ok:false,message:'账号已停用或已过期，不能新建预约；请联系管理员续期。'};


    if (action === 'listTeachers') {
      const { subject, grade, keyword } = event;
      const mode = isPreviewAdmin ? previewMode : 'real';
      const [teachers, allUsers] = await Promise.all([
        getAllRows(db.collection('teachers')),
        getAllRows(db.collection('users'))
      ]);
      const favoriteTeacherIds = Array.isArray(student.favoriteTeacherIds) ? student.favoriteTeacherIds : [];
      const selectedTeacherIds = Array.isArray(student.selectedTeacherIds) ? student.selectedTeacherIds.slice() : [];
      if(student.selectedTeacherId&&!selectedTeacherIds.includes(student.selectedTeacherId))selectedTeacherIds.push(student.selectedTeacherId);
      let list = filterPublicTeachersForMode(teachers, allUsers, mode).map(teacher => ({
        ...sanitizeTeacher(teacher),
        isFavorite:favoriteTeacherIds.includes(teacher._id),
        isSelected:selectedTeacherIds.includes(teacher._id)
      }));
      if (subject && subject !== '全部') list = list.filter(t => (t.subjects || []).includes(subject));
      if (grade && grade !== '全部') list = list.filter(t => (t.grades || []).includes(grade));
      if (keyword) {
        const kw = String(keyword).trim().toLowerCase();
        list = list.filter(t =>
          (t.name || '').toLowerCase().includes(kw) ||
          (t.schoolTag || '').toLowerCase().includes(kw) ||
          (t.tagline || '').toLowerCase().includes(kw) ||
          (t.subjects || []).join(' ').toLowerCase().includes(kw)
        );
      }
      return {
        ok:true,
        teachers:list,
        favoriteTeacherIds,
        selectedTeacherId:student.selectedTeacherId||'',
        selectedTeacherIds,
        quota:{
          trialUsedCount:Number(student.trialUsedCount||0),
          trialQuota:Number(student.trialQuota||0),
          compTrialQuota:Number(student.compTrialQuota||0),
          managementGiftQuota:Number(student.managementGiftQuota||0),
          trialCap:TRIAL_CAP,
          trialLocked:Number(student.trialUsedCount||0)>=TRIAL_CAP||Number(student.trialQuota||0)<=0
        }
      };
    }

    if (action === 'listMyTeachers') {
      const mode = isPreviewAdmin ? previewMode : 'real';
      const [packages,teachers,allUsers] = await Promise.all([
        getAllRows(db.collection('packages').where({studentId:student._id})),
        getAllRows(db.collection('teachers')),
        getAllRows(db.collection('users'))
      ]);
      const myTeachers = buildMyTeachers({student,teachers,teacherUsers:allUsers,packages,mode});
      return {
        ok:true,
        teachers:myTeachers,
        selectedTeacherId:student.selectedTeacherId||'',
        selectedTeacherIds:Array.isArray(student.selectedTeacherIds)?student.selectedTeacherIds:(student.selectedTeacherId?[student.selectedTeacherId]:[]),
        favoriteTeacherIds:Array.isArray(student.favoriteTeacherIds)?student.favoriteTeacherIds:[]
      };
    }

    if (action === 'toggleFavoriteTeacher') {
      const {teacherId}=event;
      if(!teacherId)return {ok:false,message:'缺少教师ID'};
      const mode=isPreviewAdmin?previewMode:'real';
      if(isPreviewAdmin&&(!canWritePreview||mode!=='demo'))return {ok:false,message:'真实数据预览为只读模式'};
      const result=await db.runTransaction(async tx=>{
        const current=await assertStudentForMode(tx,student._id,mode);
        const {before,after,isFavorite}=toggleFavoriteTeacherId(current,teacherId);
        if(isFavorite)await assertPublicTeacherForMode(tx,teacherId,mode);
        await tx.collection('users').doc(current._id).update({data:{
          favoriteTeacherIds:after,
          operationHistory:[...(current.operationHistory||[]).slice(-99),{
            action:isFavorite?'student_favorite_teacher':'student_unfavorite_teacher',
            by:openid,at:nowIso,teacherId,
            favoriteTeacherIdsBefore:before,favoriteTeacherIdsAfter:after,dataMode:mode
          }],
          updatedAt:nowIso
        }});
        return {isFavorite,favoriteTeacherIds:after};
      });
      return {ok:true,...result};
    }

    if (action === 'selectTeacher') {
      const {teacherId}=event;
      if(!teacherId)return {ok:false,message:'缺少教师ID'};
      const mode=isPreviewAdmin?previewMode:'real';
      if(isPreviewAdmin&&(!canWritePreview||mode!=='demo'))return {ok:false,message:'真实数据预览为只读模式'};
      const result=await db.runTransaction(async tx=>{
        const current=await assertStudentForMode(tx,student._id,mode);
        await assertPublicTeacherForMode(tx,teacherId,mode);
        const {before,after,primary,changed}=addSelectedTeacherId(current,teacherId);
        if(!changed)return {selectedTeacherId:primary,selectedTeacherIds:after,changed:false};
        await tx.collection('users').doc(current._id).update({data:{
          selectedTeacherIds:after,selectedTeacherId:primary,
          operationHistory:[...(current.operationHistory||[]).slice(-99),{
            action:'student_select_teacher',by:openid,at:nowIso,teacherId,
            selectedTeacherIdsBefore:before,selectedTeacherIdsAfter:after,
            selectedTeacherIdBefore:current.selectedTeacherId||'',selectedTeacherIdAfter:primary,dataMode:mode
          }],
          updatedAt:nowIso
        }});
        return {selectedTeacherId:primary,selectedTeacherIds:after,changed:true};
      });
      return {ok:true,...result};
    }

    if (action === 'clearSelectedTeacher') {
      const {teacherId}=event;
      const mode=isPreviewAdmin?previewMode:'real';
      if(isPreviewAdmin&&(!canWritePreview||mode!=='demo'))return {ok:false,message:'真实数据预览为只读模式'};
      const result=await db.runTransaction(async tx=>{
        const current=await assertStudentForMode(tx,student._id,mode);
        const {before,after,primary,changed}=removeSelectedTeacherId(current,teacherId||'');
        if(!changed)return {selectedTeacherId:current.selectedTeacherId||'',selectedTeacherIds:before,changed:false};
        await tx.collection('users').doc(current._id).update({data:{
          selectedTeacherIds:after,selectedTeacherId:primary,
          operationHistory:[...(current.operationHistory||[]).slice(-99),{
            action:'student_clear_selected_teacher',by:openid,at:nowIso,teacherId:teacherId||current.selectedTeacherId||'',
            selectedTeacherIdsBefore:before,selectedTeacherIdsAfter:after,
            selectedTeacherIdBefore:current.selectedTeacherId||'',selectedTeacherIdAfter:primary,dataMode:mode
          }],
          updatedAt:nowIso
        }});
        return {selectedTeacherId:primary,selectedTeacherIds:after,changed:true};
      });
      return {ok:true,...result};
    }

    if (action === 'getTeacherDetail') {
      const { teacherId } = event;
      const tRes = await db.collection('teachers').doc(teacherId).get();
      const t = tRes && tRes.data;
      const mode = isPreviewAdmin ? previewMode : 'real';
      const allUsers = await getAllRows(db.collection('users'));
      const owner = t && allUsers.find(user => user._id === t.userId);
      const validTeacherIdentity = Boolean(
        t && t._id === teacherId && t.userId && t.status !== 'deleted' && !t.isAdmin &&
        owner && owner.role === 'teacher' && owner.teacherId === t._id && owner.status !== 'deleted' &&
        isRecordForMode(t,mode) && isRecordForMode(owner,mode)
      );
      if (!validTeacherIdentity) return {ok:false,message:'教师资料不存在或不属于当前数据模式'};
      const rawPackages = await getAllRows(db.collection('packages').where({studentId:student._id,teacherId}));
      const scoped = filterStudentDataForMode({
        student,
        packages:rawPackages,
        teachers:[t],
        teacherUsers:[owner],
        mode
      });
      const teacherPackages=scoped.packages.filter(pkg=>pkg.teacherId===teacherId);
      const favoriteIds=[...new Set((Array.isArray(student.favoriteTeacherIds)?student.favoriteTeacherIds:[]).filter(Boolean))];
      const selectedIds=[...new Set([
        ...(Array.isArray(student.selectedTeacherIds)?student.selectedTeacherIds:[]),
        ...(student.selectedTeacherId?[student.selectedTeacherId]:[])
      ].filter(Boolean))];
      const isFavorite=favoriteIds.includes(teacherId);
      const isSelected=selectedIds.includes(teacherId);
      const canBook=filterPublicTeachersForMode([t],[owner],mode).length>0;
      if(!canBook&&!isFavorite&&!isSelected&&!teacherPackages.length) {
        return {ok:false,message:'该老师暂不可预约，且当前学员没有已收藏、已选择或课时包关联'};
      }
      return {
        ok:true,
        teacher:sanitizeTeacher(t),
        canBook,
        isFavorite,
        isSelected,
        activePackages:teacherPackages.filter(pkg=>pkg.status==='active'),
        quota:{
          trialUsedCount:Number(student.trialUsedCount||0),
          trialQuota:Number(student.trialQuota||0),
          compTrialQuota:Number(student.compTrialQuota||0),
          managementGiftQuota:Number(student.managementGiftQuota||0),
          trialCap:TRIAL_CAP
        }
      };
    }

    if (action === 'listMyPackages') {
      const [packages, teachers, teacherUsers] = await Promise.all([
        getAllRows(db.collection('packages').where({ studentId: student._id }).orderBy('updatedAt', 'desc')),
        getAllRows(db.collection('teachers')),
        getAllRows(db.collection('users').where({ role: 'teacher' }))
      ]);
      const visiblePackages = isPreviewAdmin
        ? filterStudentDataForMode({ student, packages, teachers, teacherUsers, mode: previewMode }).packages
        : filterStudentOperationalPackages(packages, student._id, teachers, teacherUsers);
      return { ok: true, packages: visiblePackages };
    }

    if (action === 'listMyBookings') {
      const [bookings, teachers, teacherUsers, packages] = await Promise.all([
        getAllRows(db.collection('bookings').where({ studentId: student._id }).orderBy('createdAt', 'desc')),
        getAllRows(db.collection('teachers')),
        getAllRows(db.collection('users').where({ role: 'teacher' })),
        getAllRows(db.collection('packages').where({ studentId: student._id }))
      ]);
      const isolated = isPreviewAdmin
        ? filterStudentDataForMode({ student, packages, bookings, teachers, teacherUsers, mode: previewMode })
        : {
          bookings: filterStudentOperationalBookings(bookings, student._id, teachers, teacherUsers, packages)
        };
      const operationalBookings = isolated.bookings;
      return {
        ok: true,
        bookings: operationalBookings.map(b => {
          const { operationHistory, reviewedBy, voidedBy, recalledBy, ...safe } = b;
          const replayWindow = getReplayWindow(b,nowIso);
          const hasReplay = Boolean(b.lessonLog && b.lessonLog.replayLink) &&
            !['pending_review','revision_required'].includes(b.status);
          let lessonLog = ['pending_review','revision_required'].includes(b.status)
            ? null
            : (b.lessonLog ? { ...b.lessonLog } : b.lessonLog);
          if (lessonLog) {
            lessonLog.replayLink = '';
            if (!hasReplay || replayWindow.expired || replayWindow.unknown) lessonLog.replayCode = '';
          }
          return {
            ...safe,
            lessonLog,
            hasReplay,
            replayExpiryAt: hasReplay ? replayWindow.expiryAt : '',
            replayExpired: hasReplay && replayWindow.expired,
            replayExpiryUnknown: hasReplay && replayWindow.unknown
          };
        })
      };
    }

    if (action === 'createComplaint') {
      const mode = isPreviewAdmin ? previewMode : 'real';
      if (isPreviewAdmin && (!canWritePreview || mode !== 'demo')) {
        return { ok:false, message:'真实数据预览为只读模式，不能代学员提交投诉' };
      }
      const { bookingId, problemType, description } = event;
      if (!bookingId) return { ok:false, message:'请选择具体约课记录' };
      const result = await db.runTransaction(async tx => {
        const current = await assertStudentForMode(tx, student._id, mode);
        const bookingResult = await tx.collection('bookings').doc(bookingId).get();
        const booking = bookingResult && bookingResult.data;
        if (!booking || booking.studentId !== current._id || !isRecordForMode(booking, mode)) {
          throw new Error('约课记录不存在、不属于当前学员或数据模式不匹配');
        }
        const teacher = await assertTeacherForMode(tx, booking.teacherId, mode);
        const record = buildComplaintRecord({
          student: current, booking, teacher, problemType, description,
          mode, operatorId: current._id, now: nowIso
        });
        const added = await tx.collection('complaints').add({ data: record });
        return { complaintId: added && added._id || '', complaint: record };
      });
      return { ok:true, ...result, message:'投诉已提交，管理员将按记录核查' };
    }

    if (action === 'listMyComplaints') {
      const mode = isPreviewAdmin ? previewMode : 'real';
      const [rows,bookings,teachers,teacherUsers] = await Promise.all([
        getAllRows(db.collection('complaints').where({ studentId: student._id })),
        getAllRows(db.collection('bookings').where({ studentId: student._id })),
        getAllRows(db.collection('teachers')),
        getAllRows(db.collection('users').where({ role:'teacher' }))
      ]);
      const bookingById=new Map(bookings.filter(row=>isRecordForMode(row,mode)).map(row=>[row._id,row]));
      const teacherById=new Map(teachers.filter(row=>isRecordForMode(row,mode)).map(row=>[row._id,row]));
      const ownerById=new Map(teacherUsers.filter(row=>isRecordForMode(row,mode)).map(row=>[row._id,row]));
      const safeRows=rows.filter(row=>{
        const booking=bookingById.get(row.bookingId),teacher=teacherById.get(row.teacherId),owner=teacher&&ownerById.get(teacher.userId);
        return isRecordForMode(row,mode)&&row.studentId===student._id&&Boolean(booking)&&Boolean(teacher)&&booking.studentId===student._id&&booking.teacherId===row.teacherId&&teacher.userId&&owner&&owner.role==='teacher'&&owner.teacherId===teacher._id;
      }).sort((a,b)=>String(b.createdAt||'').localeCompare(String(a.createdAt||'')));
      return { ok:true, complaints:safeRows.map(row=>({
        _id:row._id,bookingId:row.bookingId,problemType:row.problemType,description:row.description,
        status:row.status,createdAt:row.createdAt,updatedAt:row.updatedAt,resolutionNote:row.resolutionNote||''
      })) };
    }

    if (action === 'getReplayAccess') {
      const { bookingId } = event;
      if (!bookingId) return {ok:false,message:'缺少课程记录ID'};
      const mode = isPreviewAdmin ? previewMode : 'real';
      const bookingRes = await db.collection('bookings').doc(bookingId).get();
      const booking = bookingRes && bookingRes.data;
      if (!booking || booking.studentId !== student._id) return {ok:false,message:'课程记录不存在或无权查看'};
      const [teachers,teacherUsers,packages] = await Promise.all([
        getAllRows(db.collection('teachers')),
        getAllRows(db.collection('users').where({role:'teacher'})),
        getAllRows(db.collection('packages').where({studentId:student._id}))
      ]);
      const allowed = isPreviewAdmin
        ? filterStudentDataForMode({student,packages,bookings:[booking],teachers,teacherUsers,mode}).bookings.length>0
        : filterStudentOperationalBookings([booking],student._id,teachers,teacherUsers,packages).length>0;
      if (!allowed) return {ok:false,message:'课程记录不属于当前数据模式或无法通过业务关联校验'};
      if (['pending_review','revision_required'].includes(booking.status)) {
        return {ok:false,message:'回执尚未审核通过，暂不能获取回放'};
      }
      const link=String(booking.lessonLog&&booking.lessonLog.replayLink||'').trim();
      if (!link) return {ok:false,message:'该课程没有回放链接'};
      const replayWindow=getReplayWindow(booking,nowIso);
      if (replayWindow.unknown) return {ok:false,message:'缺少课程完成时间，无法验证回放有效期'};
      if (replayWindow.expired) return {ok:false,message:'回放已超过课程完成后7天的有效期'};
      if (link.startsWith('cloud://')) {
        try {
          const remainingSeconds=Math.max(1,Math.floor((replayWindow.expiryMs-Date.parse(nowIso))/1000));
          const maxAge=Math.max(1,Math.min(86400,remainingSeconds));
          const temp=await cloud.getTempFileURL({fileList:[{fileID:link,maxAge}]});
          const file=temp&&Array.isArray(temp.fileList)?temp.fileList[0]:null;
          if (!file || !file.tempFileURL) return {ok:false,message:'云回放链接暂时无法生成，请联系管理员'};
          return {ok:true,url:file.tempFileURL,accessType:'cloud',expiresAt:replayWindow.expiryAt,tempUrlMaxAge:maxAge};
        } catch(error) {
          return {ok:false,message:'云回放链接生成失败，请稍后重试'};
        }
      }
      if (!/^https?:\/\//i.test(link)) return {ok:false,message:'回放链接格式无效'};
      return {
        ok:true,url:link,accessType:'external',expiresAt:replayWindow.expiryAt,
        warning:'外部链接复制后由第三方平台控制有效期；系统只能限制小程序内再次获取。'
      };
    }

    if (action === 'createBooking') {
      const mode = isPreviewAdmin ? previewMode : 'real';
      if (isPreviewAdmin && (!canWritePreview || mode !== 'demo')) {
        return { ok: false, message: '当前为管理员预览模式，不支持代提交学员操作' };
      }
      const { teacherId, subject, type, scheduledAt, packageId, durationHours } = event;
      if (!teacherId || !subject || !scheduledAt) {
        return { ok: false, message: '请完整选择老师、科目与预约时间' };
      }
      const teacherResult = await db.collection('teachers').doc(teacherId).get();
      const selectedTeacher = teacherResult.data;
      if (!selectedTeacher || !isRecordForMode(selectedTeacher, mode) ||
          selectedTeacher.auditStatus !== 'approved' || selectedTeacher.isBlacklisted || selectedTeacher.dispatchPaused) {
        return { ok: false, message: '该老师当前不可接课' };
      }
      const ownerResult = selectedTeacher.userId
        ? await db.collection('users').doc(selectedTeacher.userId).get()
        : { data: null };
      const selectedOwner = ownerResult.data;
      if (!selectedOwner || selectedOwner.role !== 'teacher' || selectedOwner.teacherId !== selectedTeacher._id ||
          !isRecordForMode(selectedOwner, mode)) {
        return { ok: false, message: '该老师当前不可接课' };
      }

      if (type === 'trial') {
        const result = await db.runTransaction(async tx => {
          const current = await assertStudentForMode(tx, student._id, mode);
          const currentTeacher = await assertPublicTeacherForMode(tx, selectedTeacher._id, mode);
          const used = Number(current.trialUsedCount || 0);
          const quota = Number(current.trialQuota || 0);
          if (used >= TRIAL_CAP || used + quota > TRIAL_CAP) throw Error('已达到试课总次数上限6次');
          if (quota <= 0) throw Error('当前试课次数不足，请联系管理员增加次数');
          await tx.collection('users').doc(current._id).update({ data: {
            trialUsedCount: used + 1,
            trialQuota: quota - 1,
            trialQuotaHistory: [...(current.trialQuotaHistory || []).slice(-49), { action: 'student_reserve_trial', delta: -1, before: quota, after: quota - 1, usedBefore: used, usedAfter: used + 1, by: current._id, at: nowIso, dataMode: mode }],
            updatedAt: nowIso
          }});
          const added = await tx.collection('bookings').add({ data: {
            ...getModeMarker(mode),
            studentId: current._id, studentName: current.name,
            teacherId: currentTeacher._id, teacherName: currentTeacher.name,
            packageId: '', subject, type: 'trial', lessonTag: 'trial',
            status: 'pending_teacher', scheduledAt,
            durationHours: Number(durationHours || 1),
            meetingNote: '待老师确认后更新腾讯会议号', lessonLog: null,
            bookedAt: nowIso, submittedAt: '', acceptedAt: '', confirmedAt: '',
            cancelledAt: '', cancelReason: '',
            operationHistory: [{ action: 'student_book_trial', by: current._id, at: nowIso, dataMode: mode }],
            createdAt: nowIso, updatedAt: nowIso
          }});
          return added._id;
        });
        return { ok: true, bookingId: result, message: '已使用1次试课权益提交预约' };
      }

      if (type === 'comp_trial') {
        const result = await db.runTransaction(async tx => {
          const current = await assertStudentForMode(tx, student._id, mode);
          const currentTeacher = await assertPublicTeacherForMode(tx, selectedTeacher._id, mode);
          const quota = Number(current.compTrialQuota || 0);
          if (quota < 1) throw Error('当前没有可用的补偿试课次数，请联系管理员');
          await tx.collection('users').doc(current._id).update({ data: {
            compTrialQuota: quota - 1,
            compTrialQuotaHistory: [...(current.compTrialQuotaHistory || []).slice(-49), {
              action: 'student_reserve_comp_trial',
              delta: -1,
              before: quota,
              after: quota - 1,
              by: current._id,
              at: nowIso,
              dataMode: mode
            }],
            updatedAt: nowIso
          }});
          const added = await tx.collection('bookings').add({ data: {
            ...getModeMarker(mode),
            studentId: current._id, studentName: current.name,
            teacherId: currentTeacher._id, teacherName: currentTeacher.name,
            packageId: '', subject, type: 'comp_trial', lessonTag: 'comp_trial',
            status: 'pending_teacher', scheduledAt,
            durationHours: Number(durationHours || 1),
            meetingNote: '待老师确认后更新腾讯会议号', lessonLog: null,
            bookedAt: nowIso, submittedAt: '', acceptedAt: '', confirmedAt: '',
            cancelledAt: '', cancelReason: '',
            operationHistory: [{ action: 'student_book_comp_trial', by: current._id, at: nowIso, dataMode: mode }],
            createdAt: nowIso, updatedAt: nowIso
          }});
          return added._id;
        });
        return { ok: true, bookingId: result, message: '已使用1次补偿试课权益提交预约' };
      }

      if (type === 'management_gift') {
        const result = await db.runTransaction(async tx => {
          const current = await assertStudentForMode(tx, student._id, mode);
          const currentTeacher = await assertPublicTeacherForMode(tx, selectedTeacher._id, mode);
          const giftQuota = Number(current.managementGiftQuota || 0);
          if (giftQuota < 1) throw Error('当前没有可用的管理赠课，请联系管理员');
          await tx.collection('users').doc(current._id).update({ data: {
            managementGiftQuota: giftQuota - 1,
            managementGiftHistory: [...(current.managementGiftHistory || []).slice(-49), { action: 'student_reserve_management_gift', delta: -1, before: giftQuota, after: giftQuota - 1, by: current._id, at: nowIso, dataMode: mode }],
            updatedAt: nowIso
          }});
          const added = await tx.collection('bookings').add({ data: {
            ...getModeMarker(mode),
            studentId: current._id, studentName: current.name,
            teacherId: currentTeacher._id, teacherName: currentTeacher.name,
            packageId: '', subject, type: 'management_gift', lessonTag: 'management_gift',
            status: 'pending_teacher', scheduledAt,
            durationHours: Number(durationHours || 1),
            meetingNote: '待老师确认后更新腾讯会议号', lessonLog: null,
            bookedAt: nowIso, submittedAt: '', acceptedAt: '', confirmedAt: '',
            operationHistory: [{ action: 'student_book_management_gift', by: current._id, at: nowIso, dataMode: mode }],
            createdAt: nowIso, updatedAt: nowIso
          }});
          return added._id;
        });
        return { ok: true, bookingId: result, message: '已使用1节管理赠课提交预约' };
      }

      if (type === 'formal') {
        if (!packageId) return { ok: false, message: '请选择正课课时包' };
        const bookingId = await db.runTransaction(async tx => {
          const currentStudent = await assertStudentForMode(tx, student._id, mode);
          const currentTeacher = await assertPublicTeacherForMode(tx, selectedTeacher._id, mode);
          const packageResult = await tx.collection('packages').doc(packageId).get();
          const pkg = packageResult.data;
          if (!pkg || !isRecordForMode(pkg, mode) || pkg.studentId !== currentStudent._id ||
              pkg.teacherId !== currentTeacher._id || pkg.status !== 'active') {
            throw Error('正课课时包无效、数据模式不匹配或归属不匹配');
          }
          if (Number(pkg.remainingLessons || 0) < 1) throw Error('正课剩余课时不足');
          await tx.collection('packages').doc(packageId).update({ data: {
            remainingLessons: Number(pkg.remainingLessons || 0) - 1,
            pendingLessons: Number(pkg.pendingLessons || 0) + 1,
            operationHistory: [...(pkg.operationHistory || []), {
              action: 'student_reserve_formal', by: currentStudent._id, at: nowIso,
              remainingBefore: Number(pkg.remainingLessons || 0),
              remainingAfter: Number(pkg.remainingLessons || 0) - 1,
              pendingBefore: Number(pkg.pendingLessons || 0),
              pendingAfter: Number(pkg.pendingLessons || 0) + 1,
              dataMode: mode
            }],
            updatedAt: nowIso
          }});
          const added = await tx.collection('bookings').add({ data: {
            ...getModeMarker(mode),
            studentId: currentStudent._id, studentName: currentStudent.name,
            teacherId: currentTeacher._id, teacherName: currentTeacher.name,
            packageId, subject: pkg.subject, type: 'formal', lessonTag: 'formal',
            status: 'pending_teacher', scheduledAt,
            durationHours: Number(durationHours || 1),
            meetingNote: '待老师确认后更新腾讯会议号', lessonLog: null,
            bookedAt: nowIso, submittedAt: '', acceptedAt: '', confirmedAt: '',
            cancelledAt: '', cancelReason: '',
            operationHistory: [{ action: 'student_book_formal', by: currentStudent._id, at: nowIso, dataMode: mode }],
            createdAt: nowIso, updatedAt: nowIso
          }});
          return added._id;
        });
        return { ok: true, bookingId, message: '正课预约已提交，已锁定1节课时' };
      }

      return { ok: false, message: '不支持的预约类型' };
    }

        if (action === 'cancelBooking') {
      const mode = isPreviewAdmin ? previewMode : 'real';
      if (isPreviewAdmin && (!canWritePreview || mode !== 'demo')) return { ok: false, message: 'Preview is read-only' };
      const { bookingId, reason } = event;
      const result = await db.runTransaction(async tx => {
        const bookingRef = tx.collection('bookings').doc(bookingId);
        const bookingResult = await bookingRef.get();
        const booking = bookingResult.data;
        if (!booking || booking.studentId !== student._id) throw Error('订单不存在或无权操作');
        if (!isRecordForMode(booking, mode)) throw Error('课程记录不属于当前数据模式，已停止取消');
        const currentStudent = await assertStudentForMode(tx, student._id, mode);
        if (!['pending_teacher', 'confirmed'].includes(booking.status)) throw Error('当前状态不支持取消');
        if (!booking.teacherId) throw Error('预约缺少教师关联，已停止取消');
        const currentTeacher = await assertTeacherForMode(tx, booking.teacherId, mode);
        const memo = reason || '学生取消预约';
        if (booking.type === 'formal' && !booking.packageId) throw Error('正课预约缺少关联课时包，不能取消');
        if (booking.type === 'formal' && booking.packageId) {
          const packageRef = tx.collection('packages').doc(booking.packageId);
          const packageResult = await packageRef.get();
          const pkg = packageResult.data;
          if (!pkg || !isRecordForMode(pkg, mode) || pkg.studentId !== currentStudent._id || pkg.teacherId !== currentTeacher._id) {
            throw Error('关联课时包不存在、数据模式不匹配或归属不匹配');
          }
          const diff = (new Date(booking.scheduledAt).getTime() - now.getTime()) / 3600000;
          if (booking.status === 'pending_teacher' || diff >= CANCEL_THRESHOLD_HOURS) {
            await packageRef.update({ data: {
              remainingLessons: Number(pkg.remainingLessons || 0) + 1,
              pendingLessons: Math.max(0, Number(pkg.pendingLessons || 0) - 1),
              operationHistory: [...(pkg.operationHistory || []), {
                action: 'student_cancel_formal', by: currentStudent._id, at: nowIso,
                remainingBefore: Number(pkg.remainingLessons || 0),
                remainingAfter: Number(pkg.remainingLessons || 0) + 1,
                pendingBefore: Number(pkg.pendingLessons || 0),
                pendingAfter: Math.max(0, Number(pkg.pendingLessons || 0) - 1),
                dataMode: mode
              }],
              updatedAt: nowIso
            }});
            await bookingRef.update({ data: {
              status: 'cancelled', cancelledAt: nowIso, cancelReason: memo,
              operationHistory: [...(booking.operationHistory || []), { action: 'student_cancel', by: currentStudent._id, at: nowIso, reason: memo, fromStatus: booking.status, dataMode: mode }],
              updatedAt: nowIso
            }});
            return { ok: true, noShow: false, message: '预约已取消，正课课时已退回' };
          }
          await packageRef.update({ data: {
            pendingLessons: Math.max(0, Number(pkg.pendingLessons || 0) - 1),
            noShowLessons: Number(pkg.noShowLessons || 0) + 1,
            operationHistory: [...(pkg.operationHistory || []), {
              action: 'student_no_show_formal', by: currentStudent._id, at: nowIso,
              pendingBefore: Number(pkg.pendingLessons || 0),
              pendingAfter: Math.max(0, Number(pkg.pendingLessons || 0) - 1),
              noShowBefore: Number(pkg.noShowLessons || 0),
              noShowAfter: Number(pkg.noShowLessons || 0) + 1,
              dataMode: mode
            }],
            updatedAt: nowIso
          }});
          await bookingRef.update({ data: {
            status: 'no_show', cancelledAt: nowIso, cancelReason: memo,
            operationHistory: [...(booking.operationHistory || []), { action: 'student_no_show', by: currentStudent._id, at: nowIso, reason: memo, fromStatus: booking.status, dataMode: mode }],
            updatedAt: nowIso
          }});
          return { ok: true, noShow: true, message: '按爽约规则扣除正课课时' };
        }
        if (['trial', 'comp_trial', 'management_gift'].includes(booking.type)) {
          const userRef = tx.collection('users').doc(currentStudent._id);
          if (booking.type === 'trial') await userRef.update({ data: {
            trialUsedCount: Math.max(0, Number(currentStudent.trialUsedCount || 0) - 1),
            trialQuota: Number(currentStudent.trialQuota || 0) + 1,
            trialQuotaHistory: [...(currentStudent.trialQuotaHistory || []).slice(-49), {
              action: 'student_cancel_trial', delta: 1,
              before: Number(currentStudent.trialQuota || 0),
              after: Number(currentStudent.trialQuota || 0) + 1,
              usedBefore: Number(currentStudent.trialUsedCount || 0),
              usedAfter: Math.max(0, Number(currentStudent.trialUsedCount || 0) - 1),
              by: currentStudent._id, at: nowIso, dataMode: mode
            }],
            updatedAt: nowIso
          }});
          if (booking.type === 'comp_trial') await userRef.update({ data: {
            compTrialQuota: Number(currentStudent.compTrialQuota || 0) + 1,
            compTrialQuotaHistory: [...(currentStudent.compTrialQuotaHistory || []).slice(-49), {
              action: 'student_cancel_comp_trial', delta: 1, by: currentStudent._id, at: nowIso, dataMode: mode
            }],
            updatedAt: nowIso
          }});
          if (booking.type === 'management_gift') await userRef.update({ data: {
            managementGiftQuota: Number(currentStudent.managementGiftQuota || 0) + 1,
            managementGiftHistory: [...(currentStudent.managementGiftHistory || []).slice(-49), {
              action: 'student_cancel_management_gift', delta: 1,
              before: Number(currentStudent.managementGiftQuota || 0),
              after: Number(currentStudent.managementGiftQuota || 0) + 1,
              by: currentStudent._id, at: nowIso, dataMode: mode
            }],
            updatedAt: nowIso
          }});
        }
        await bookingRef.update({ data: {
          status: 'cancelled', cancelledAt: nowIso, cancelReason: memo,
          operationHistory: [...(booking.operationHistory || []), { action: 'student_cancel', by: currentStudent._id, at: nowIso, reason: memo, fromStatus: booking.status, dataMode: mode }],
          updatedAt: nowIso
        }});
        return { ok: true, message: '预约已取消，对应权益已退回' };
      });
      return result;
    }

        if (action === 'confirmLesson') {
      const mode = isPreviewAdmin ? previewMode : 'real';
      if (isPreviewAdmin && (!canWritePreview || mode !== 'demo')) {
        return { ok: false, message: '当前预览模式只允许确认隔离的示例课程' };
      }
      const { bookingId } = event;
      const result = await lessonFlow.complete(bookingId, 'parent', nowIso, student._id, mode);
      return result ? { ok: true, message: '已确认消课' } : { ok: false, message: '该回执已处理或不在待确认状态' };
    }
    if (action === 'confirmLessonLegacyDisabled') {
      return { ok: false, message: '旧版确认入口已停用，请使用事务确认' };
      if (isPreviewAdmin) {
        return { ok: false, message: '当前为管理员预览模式，不支持代提交学员操作' };
      }
      const { bookingId } = event;
      const bRes = await db.collection('bookings').doc(bookingId).get();
      const b = bRes.data;
      if (!b || b.studentId !== student._id) {
        return { ok: false, message: '订单不存在或无权操作' };
      }
      if (b.status !== 'pending_confirm') {
        return { ok: false, message: '当前订单无需确认消课' };
      }
      await db.collection('bookings').doc(bookingId).update({
        data: { status: 'completed', confirmedAt: nowIso, updatedAt: nowIso }
      });
      if (b.type === 'formal' && b.packageId) {
        await db.collection('packages').doc(b.packageId).update({
          data: {
            pendingLessons: _.inc(-1),
            usedLessons: _.inc(1),
            updatedAt: nowIso
          }
        });
      }
      return { ok: true, message: '已确认消课，感谢反馈' };
    }

    return { ok: false, message: '未知 student 操作' };
  } catch (err) {
    console.error('[student] error', err);
    return { ok: false, message: err.message || '服务异常' };
  }
};
