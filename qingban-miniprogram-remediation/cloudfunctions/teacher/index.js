const cloud = require('wx-server-sdk');
const crypto = require('crypto');
const { normalizeExternalLink, detectProvider, extractShareCode, isCloudFileId } = require('./linkProviders');
const lessonFlow = require("./lessonFlow");
const { normalizeLessonReceipt } = require('./receiptValidation');
const { isDemoRecord, isRecordForMode, filterTeacherOperationalData, filterTeacherDataForMode, resolveTeacherPreviewAccess } = require("./dataIsolation");
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database({ throwOnNotFound: false });
const _ = db.command;

function cleanStr(val, maxLen = 300) {
  return String(val == null ? '' : val).trim().slice(0, maxLen);
}

function cleanUrl(val) {
  const s = cleanStr(val, 600);
  if (!s) return '';
  if (/^(cloud:\/\/|https?:\/\/)/i.test(s)) return s;
  return '';
}

function getModeMarker(mode) {
  return mode === 'demo'
    ? { isDemo: true, dataOrigin: 'demo' }
    : { isDemo: false, dataOrigin: 'real' };
}

function stableStringify(value) {
  if (value === undefined) return 'null';
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(stableStringify).join(',') + ']';
  const keys = Object.keys(value).filter(key => value[key] !== undefined).sort();
  return '{' + keys.map(key => JSON.stringify(key) + ':' + stableStringify(value[key])).join(',') + '}';
}

async function requireTeacher(openid, previewTeacherId, dataMode) {
  if (!openid) throw new Error('未获取到微信身份信息，请重新进入小程序后再试');
  const res = await db.collection('users').where({ _openid: openid }).limit(1).get();
  const user = res.data && res.data[0];
  if (!user) throw new Error('无权限：仅老师账号可访问');
  if (!isRecordForMode(user, 'real')) throw new Error('账号未明确归属真实数据，不可访问真实教师工作台');
  if (user.role === 'admin') {
    if (!previewTeacherId) throw new Error('请先在管理总览选择要预览的教师');
    const tRes = await db.collection('teachers').doc(previewTeacherId).get();
    const target = tRes.data;
    if (!target || !target.userId || target.status === 'deleted') throw new Error('所选教师资料不存在或不可预览');
    const ownerRes = await db.collection('users').doc(target.userId).get();
    const previewAccess = resolveTeacherPreviewAccess({ adminUser: user, targetTeacher: target, targetOwner: ownerRes.data, dataMode });
    return { user, teacher: target, teacherOwner: ownerRes.data, isPreviewAdmin: true, previewMode: previewAccess.mode, canWritePreview: previewAccess.canWrite };
  }
  if (user.role !== 'teacher' || !user.teacherId) throw new Error('无权限：仅老师账号可访问');
  const tRes = await db.collection('teachers').doc(user.teacherId).get();
  if (!tRes.data || tRes.data.status === 'deleted' || !isRecordForMode(tRes.data, 'real')) throw new Error('老师档案不存在、已删除或未明确归属真实数据');
  return { user, teacher: tRes.data, teacherOwner: user, isPreviewAdmin: false, previewMode: 'real', canWritePreview: false };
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
async function assertRealStudent(tx, studentId) {
  const result = await tx.collection('users').doc(studentId).get();
  const student = result.data;
  if (!student || student.role !== 'student' || student.status === 'deleted' || !isRecordForMode(student, 'real')) {
    throw Error('关联学员不存在或未明确归属真实数据，已停止操作');
  }
  return student;
}

async function assertRealTeacher(tx, teacherId) {
  const result = await tx.collection('teachers').doc(teacherId).get();
  const currentTeacher = result.data;
  if (!currentTeacher || !currentTeacher.userId || !isRecordForMode(currentTeacher, 'real')) {
    throw Error('教师档案不存在或未明确归属真实数据，已停止操作');
  }
  const ownerResult = await tx.collection('users').doc(currentTeacher.userId).get();
  const owner = ownerResult.data;
  if (!owner || owner.role !== 'teacher' || owner.teacherId !== currentTeacher._id || !isRecordForMode(owner, 'real')) {
    throw Error('教师账号关联不匹配或未明确归属真实数据，已停止操作');
  }
  return currentTeacher;
}

async function assertStudentForMode(tx, studentId, mode) {
  const result = await tx.collection('users').doc(studentId).get();
  const student = result.data;
  if (!student || student.role !== 'student' || student.status === 'deleted' || !isRecordForMode(student, mode)) {
    throw Error('关联学员不存在、数据模式不匹配或账号类型不正确，已停止操作');
  }
  return student;
}

async function assertTeacherForMode(tx, teacherId, mode, expectedOwnerId) {
  const result = await tx.collection('teachers').doc(teacherId).get();
  const currentTeacher = result.data;
  if (!currentTeacher || !currentTeacher.userId || !isRecordForMode(currentTeacher, mode) ||
      (expectedOwnerId && currentTeacher.userId !== expectedOwnerId)) {
    throw Error('教师档案不存在、数据模式不匹配或归属不一致，已停止操作');
  }
  const ownerResult = await tx.collection('users').doc(currentTeacher.userId).get();
  const owner = ownerResult.data;
  if (!owner || owner.role !== 'teacher' || owner.teacherId !== currentTeacher._id || !isRecordForMode(owner, mode)) {
    throw Error('教师账号关联不匹配或数据模式不匹配，已停止操作');
  }
  return currentTeacher;
}
exports.main = async (event) => {
  const { action } = event || {};
  const openid = cloud.getWXContext().OPENID;
  const nowIso = new Date().toISOString();

  try {
    const { user, teacher, teacherOwner, isPreviewAdmin, previewMode, canWritePreview } = await requireTeacher(openid, event.previewTeacherId, event.dataMode);
    const accountExpiry=user&&user.validUntil?Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(String(user.validUntil))?String(user.validUntil)+'T23:59:59.999+08:00':String(user.validUntil)):null;
    const accountBlocked=!isPreviewAdmin&&Boolean(user&&(user.status==='disabled'||user.status==='expired'||(Number.isFinite(accountExpiry)&&accountExpiry<=Date.parse(nowIso))));
    if(accountBlocked&&['respondBooking','createCourtesyLesson','updateProfile'].includes(action))return {ok:false,message:'教师账号已停用或已过期，不能接收新预约或新增业务；已完成课程的回执流程仍可继续。'};


    if (action === 'getDashboard') {
      const [rawPackages, rawBookings, students, cfgRes] = await Promise.all([
        getAllRows(db.collection('packages').where({ teacherId: teacher._id })),
        getAllRows(db.collection('bookings').where({ teacherId: teacher._id }).orderBy('createdAt', 'desc')),
        getAllRows(db.collection('users').where({ role: 'student' })),
        db.collection('app_config').doc('global_config').get().catch(() => ({ data: {} }))
      ]);
      const operational = isPreviewAdmin
        ? filterTeacherDataForMode({ teacher, teacherOwner, students, packages: rawPackages, bookings: rawBookings, mode: previewMode })
        : filterTeacherOperationalData({ students, packages: rawPackages, bookings: rawBookings });
      const packages = operational.packages;
      const bookings = operational.bookings;
      const cfg = cfgRes.data || {};

      // Exclude courtesy from trial conversion rate
      const trialCompleted = bookings.filter((b) => (b.type === 'trial' || b.type === 'comp_trial') && b.status === 'completed').length;
      const convertedStudents = new Set(packages.map((p) => p.studentId)).size;
      const pendingConfirm = bookings.filter((b) => ['pending_review', 'revision_required', 'pending_parent_confirm', 'pending_confirm'].includes(b.status)).length;
      const pendingTeacher = bookings.filter((b) => b.status === 'pending_teacher').length;
      const courtesyUsed = Number(teacher.courtesyUsedHours || 0);
      const courtesyLimit = Number(teacher.courtesyQuotaHours || 3);

      return {
        ok: true,
        teacher,
        stats: {
          pendingTeacher,
          pendingConfirm,
          activePackages: packages.filter((p) => p.status === 'active').length,
          trialCompleted,
          convertedStudents,
          conversionRate: trialCompleted > 0 ? Math.min(100, Math.round((convertedStudents / trialCompleted) * 100)) : 0,
          courtesyUsed,
          courtesyRemaining: Math.max(0, courtesyLimit - courtesyUsed),
          teacherGiftQuota: Number(teacher.teacherGiftQuota || 0),
          teacherGiftUsed: Number(teacher.teacherGiftUsed || 0)
        },
        wecom: teacher.auditStatus === 'approved' ? {
          inviteText: cfg.wecomInviteText || '请联系教务获取老师对接群口令',
          qrUrl: cfg.wecomQrUrl || '',
          qrTip: cfg.wecomQrTip || ''
        } : null
      };
    }

    if (action === 'updateProfile') {
      if (isPreviewAdmin && (!canWritePreview || previewMode !== 'demo')) {
        return { ok: false, message: '当前为管理员预览模式，仅支持查看' };
      }
      const updateResult = await db.runTransaction(async tx => {
        const currentTeacherResult = await tx.collection('teachers').doc(teacher._id).get();
        const currentTeacher = currentTeacherResult.data;
        if (!currentTeacher || currentTeacher._id !== teacher._id) throw Error('教师档案不存在，已停止更新');
        if (isPreviewAdmin) {
          const ownerResult = await tx.collection('users').doc(currentTeacher.userId || '').get();
          const owner = ownerResult.data;
          if (previewMode !== 'demo' || !canWritePreview ||
              !isRecordForMode(currentTeacher, 'demo') ||
              !owner || owner.role !== 'teacher' || owner.teacherId !== currentTeacher._id ||
              !isRecordForMode(owner, 'demo')) {
            throw Error('教师档案或账号不属于当前示例数据，已停止更新');
          }
        } else if (!isRecordForMode(currentTeacher, 'real') ||
                   currentTeacher.userId !== user._id ||
                   user.role !== 'teacher' || !isRecordForMode(user, 'real')) {
          throw Error('仅允许教师本人更新明确归属真实数据的档案');
        }
      const {
        schoolTag, gradeYear, education, degree, teachingExperience, specialties, subjects, grades, mode, tagline, bio,
        availableSlots, highlights, themeColor,
        photoUrl, videoTitle, videoUrl, videoCode, videoDuration, videoCoverUrl, portfolioImages, portfolioVideos
      } = event;

      const rawPhoto = photoUrl !== undefined ? String(photoUrl || '').trim() : undefined;
      const rawVideo = videoUrl !== undefined ? String(videoUrl || '').trim() : undefined;
      const rawCover = videoCoverUrl !== undefined ? String(videoCoverUrl || '').trim() : undefined;
      const rawImages = Array.isArray(portfolioImages) ? portfolioImages.slice(0,12) : undefined;
      const rawVideos = Array.isArray(portfolioVideos) ? portfolioVideos.slice(0,20) : undefined;
      const existingVideoUrls = new Set([
        ...(Array.isArray(currentTeacher.portfolioVideos) ? currentTeacher.portfolioVideos.map(item => item && item.url) : []),
        currentTeacher.videoUrl
      ].filter(Boolean));
      if (rawImages && rawImages.some(x => x && x.url && !cleanUrl(x.url))) return {ok:false,message:'形象图片地址无效，请重新上传'};
      if (rawVideos && rawVideos.some(x => x && x.coverUrl && !cleanUrl(x.coverUrl))) return {ok:false,message:'视频封面地址无效，请重新上传'};

      if (rawPhoto && !cleanUrl(rawPhoto)) {
        return { ok: false, message: '形象照地址格式不正确，请重新上传' };
      }
      const isLegacyVideoUrl = value => isCloudFileId(value) && existingVideoUrls.has(value);
      if (rawVideo && !rawVideos && !isLegacyVideoUrl(rawVideo) && !normalizeExternalLink(rawVideo)) {
        return { ok: false, message: '试讲链接请填写腾讯会议或网盘分享链接（http/https）' };
      }
      if (rawCover && !cleanUrl(rawCover)) {
        return { ok: false, message: '视频封面地址格式不正确，请重新上传' };
      }

      const updateData = {
        schoolTag: schoolTag !== undefined ? cleanStr(schoolTag, 60) : currentTeacher.schoolTag,
        gradeYear: gradeYear !== undefined ? cleanStr(gradeYear, 30) : currentTeacher.gradeYear,
        education: education !== undefined ? cleanStr(education, 80) : currentTeacher.education,
        degree: degree !== undefined ? cleanStr(degree, 80) : currentTeacher.degree,
        teachingExperience: teachingExperience !== undefined ? cleanStr(teachingExperience, 1200) : currentTeacher.teachingExperience,
        specialties: Array.isArray(specialties) ? specialties.slice(0, 20).map(s => cleanStr(s, 40)).filter(Boolean) : currentTeacher.specialties,
        subjects: Array.isArray(subjects) ? subjects.map((s) => cleanStr(s, 20)).filter(Boolean) : currentTeacher.subjects,
        grades: Array.isArray(grades) ? grades.map((s) => cleanStr(s, 20)).filter(Boolean) : currentTeacher.grades,
        mode: cleanStr(mode, 40) || currentTeacher.mode || '线上腾讯会议',
        tagline: tagline !== undefined ? cleanStr(tagline, 120) : currentTeacher.tagline,
        bio: bio !== undefined ? cleanStr(bio, 800) : currentTeacher.bio,
        availableSlots: Array.isArray(availableSlots) ? availableSlots.map((s) => cleanStr(s, 40)).filter(Boolean) : currentTeacher.availableSlots,
        highlights: Array.isArray(highlights) ? highlights.map((s) => cleanStr(s, 24)).filter(Boolean) : currentTeacher.highlights,
        themeColor: cleanStr(themeColor, 20) || currentTeacher.themeColor || '#0F766E',
        updatedAt: nowIso
      };

      if (rawImages) {
        updateData.portfolioImages = rawImages.filter(x => x && cleanUrl(x.url)).map((x,i)=>({id:cleanStr(x.id,80)||'img_'+i,url:cleanUrl(x.url),title:cleanStr(x.title,80),sortOrder:Number.isFinite(Number(x.sortOrder))?Number(x.sortOrder):i,updatedAt:nowIso}));
        updateData.photoUrl = updateData.portfolioImages[0] ? updateData.portfolioImages[0].url : '';
      }
      if (rawVideos) {
        const normalizedVideos = [];
        for (let i = 0; i < rawVideos.length; i += 1) {
          const item = rawVideos[i];
          if (!item) continue;
          const rawUrl = String(item.url || '').trim();
          if (!rawUrl) continue;
          const legacyCloud = isLegacyVideoUrl(rawUrl);
          const url = legacyCloud ? rawUrl : normalizeExternalLink(rawUrl);
          if (!url) {
            return { ok: false, message: '授课视频请填写腾讯会议回放或网盘分享链接，不再支持上传视频文件' };
          }
          const provider = legacyCloud
            ? { key: 'legacy_cloud', label: '历史云存储（需复制链接）' }
            : detectProvider(url);
          normalizedVideos.push({
            id: cleanStr(item.id, 80) || 'video_' + i,
            title: cleanStr(item.title, 80) || '授课视频 ' + (i + 1),
            description: cleanStr(item.description, 500),
            url,
            linkProvider: provider.key,
            linkLabel: provider.label,
            code: cleanStr(item.code, 30) || cleanStr(extractShareCode(rawUrl), 30),
            duration: cleanStr(item.duration, 30),
            coverUrl: cleanUrl(item.coverUrl),
            sortOrder: Number.isFinite(Number(item.sortOrder)) ? Number(item.sortOrder) : i,
            updatedAt: nowIso
          });
        }
        updateData.portfolioVideos = normalizedVideos;
        const first = updateData.portfolioVideos[0] || {};
        updateData.videoTitle = first.title || '';
        updateData.videoUrl = first.url || '';
        updateData.videoCode = first.code || '';
        updateData.videoDuration = first.duration || '';
        updateData.videoCoverUrl = first.coverUrl || '';
      }
      if (photoUrl !== undefined && !rawImages) updateData.photoUrl = cleanUrl(photoUrl);
      if (videoTitle !== undefined && !rawVideos) updateData.videoTitle = cleanStr(videoTitle, 80);
      if (videoUrl !== undefined && !rawVideos) {
        const raw = String(videoUrl || '').trim();
        updateData.videoUrl = raw ? (isLegacyVideoUrl(raw) ? raw : normalizeExternalLink(raw)) : '';
        const provider = isLegacyVideoUrl(raw) ? { key: 'legacy_cloud', label: '历史云存储（需复制链接）' } : detectProvider(updateData.videoUrl);
        updateData.videoLabel = provider.label;
      }
      if (videoCode !== undefined && !rawVideos) updateData.videoCode = cleanStr(videoCode, 30) || cleanStr(extractShareCode(rawVideo), 30);
      else if (rawVideo && !rawVideos) updateData.videoCode = cleanStr(extractShareCode(rawVideo), 30) || currentTeacher.videoCode || '';
      if (videoDuration !== undefined && !rawVideos) updateData.videoDuration = cleanStr(videoDuration, 30);
      if (videoCoverUrl !== undefined && !rawVideos) updateData.videoCoverUrl = cleanUrl(videoCoverUrl);

      await tx.collection('teachers').doc(currentTeacher._id).update({ data: updateData });
      return { ok: true, message: '名片与档案已更新' };
      });
      return updateResult;
    }

    if (action === 'listStudents') {
      const [rawPackages, rawBookings, allStudents] = await Promise.all([
        getAllRows(db.collection('packages').where({ teacherId: teacher._id })),
        getAllRows(db.collection('bookings').where({ teacherId: teacher._id })),
        getAllRows(db.collection('users').where({ role: 'student' }))
      ]);
      const operational = isPreviewAdmin
        ? filterTeacherDataForMode({ teacher, teacherOwner, students: allStudents, packages: rawPackages, bookings: rawBookings, mode: previewMode })
        : filterTeacherOperationalData({ students: allStudents, packages: rawPackages, bookings: rawBookings });
      const linkedIds = new Set([...operational.packages, ...operational.bookings].map(row => row.studentId).filter(Boolean));
      const students = operational.students.filter(student => linkedIds.has(student._id));
      return { ok: true, students: students.map(student => ({ _id: student._id, name: student.name || '未命名学员', grade: student.grade || '' })) };
    }
    if (action === 'listPackages') {
      const [rawPackages, students] = await Promise.all([
        getAllRows(db.collection('packages').where({ teacherId: teacher._id }).orderBy('updatedAt', 'desc')),
        getAllRows(db.collection('users').where({ role: 'student' }))
      ]);
      const operational = isPreviewAdmin
        ? filterTeacherDataForMode({ teacher, teacherOwner, students, packages: rawPackages, bookings: [], mode: previewMode })
        : filterTeacherOperationalData({ students, packages: rawPackages, bookings: [] });
      return { ok: true, packages: operational.packages };
    }

    if (action === 'requestClosePackage') {
      const mode = isPreviewAdmin ? previewMode : 'real';
      if (isPreviewAdmin && (!canWritePreview || mode !== 'demo')) return {ok:false,message:'当前为管理员预览模式，仅支持查看'};
      const {packageId}=event;
      await db.runTransaction(async tx=>{
        const ref=tx.collection('packages').doc(packageId),res=await ref.get(),pkg=res.data;
        const currentTeacher = await assertTeacherForMode(tx, teacher._id, mode, teacherOwner && teacherOwner._id);
        if(!pkg || !isRecordForMode(pkg, mode) || pkg.teacherId!==currentTeacher._id) throw Error('课时包不存在、数据模式不匹配或无权操作');
        await assertStudentForMode(tx, pkg.studentId, mode);
        if(pkg.status!=='active') throw Error('该课时包已提交结单或已完结');
        if(Number(pkg.remainingLessons||0)!==0||Number(pkg.pendingLessons||0)!==0) throw Error('仅当剩余未消课与待确认消课均为 0 时才可提交结单');
        await ref.update({data:{status:'pending_close',closeRequestedAt:nowIso,operationHistory:[...(pkg.operationHistory||[]),{action:'teacher_request_close',by:currentTeacher._id,at:nowIso,fromStatus:pkg.status,dataMode:mode}],updatedAt:nowIso}});
      });
      return {ok:true,message:'已提交结单申请，等待管理员确认结单'};
    }

    if (action === 'listBookings') {
      const [rawBookings, rawPackages, students] = await Promise.all([
        getAllRows(db.collection('bookings').where({ teacherId: teacher._id }).orderBy('createdAt', 'desc')),
        getAllRows(db.collection('packages').where({ teacherId: teacher._id })),
        getAllRows(db.collection('users').where({ role: 'student' }))
      ]);
      const operational = isPreviewAdmin
        ? filterTeacherDataForMode({ teacher, teacherOwner, students, packages: rawPackages, bookings: rawBookings, mode: previewMode })
        : filterTeacherOperationalData({ students, packages: rawPackages, bookings: rawBookings });
      return { ok: true, bookings: operational.bookings.map(booking => {
        const { operationHistory, reviewedBy, voidedBy, recalledBy, ...safe } = booking;
        return safe;
      }) };
    }

    if (action === 'respondBooking') {
      const mode = isPreviewAdmin ? previewMode : 'real';
      if (isPreviewAdmin && (!canWritePreview || mode !== 'demo')) {
        return {ok:false,message:'当前为管理员预览模式，仅支持查看'};
      }
      const {bookingId,decision,newScheduledAt,meetingNote,rejectionReason}=event;
      const result=await db.runTransaction(async tx=>{
        const ref=tx.collection('bookings').doc(bookingId),res=await ref.get(),b=res.data;
        if(!b||b.teacherId!==teacher._id) throw Error('订单不存在或无权操作');
        if(!isRecordForMode(b, mode)) throw Error('课程记录不属于当前数据模式，已停止教师操作');
        const currentTeacher = await assertTeacherForMode(tx, teacher._id, mode, teacherOwner && teacherOwner._id);
        const student = await assertStudentForMode(tx, b.studentId, mode);
        let bookingPackage = null;
        if (b.packageId) {
          const packageResult = await tx.collection('packages').doc(b.packageId).get();
          bookingPackage = packageResult.data;
          if (!bookingPackage || !isRecordForMode(bookingPackage, mode) ||
              bookingPackage.studentId !== student._id || bookingPackage.teacherId !== currentTeacher._id) {
            throw Error('关联课时包不存在、数据模式不匹配或归属不一致，已停止教师操作');
          }
        } else if (b.type === 'formal') {
          throw Error('正课预约缺少关联课时包，已停止教师操作');
        }
        if(decision==='accept'){
          if(b.status!=='pending_teacher') throw Error('只有待老师接课的预约可以接课');
          await ref.update({data:{status:'confirmed',acceptedAt:nowIso,acceptedBy:currentTeacher._id,meetingNote:meetingNote||b.meetingNote||'待更新腾讯会议号',operationHistory:[...(b.operationHistory||[]),{action:'teacher_accept',by:currentTeacher._id,at:nowIso,fromStatus:b.status,dataMode:mode}],updatedAt:nowIso}});
          return 'accepted';
        }
        if(decision==='reject'){
          if(b.status!=='pending_teacher') throw Error('只有待老师接课的预约可以拒绝');
          const reason=String(rejectionReason||'').trim().slice(0,500);
          if(!reason) throw Error('请填写拒绝原因');
          let restoredEntitlement='';
          if(b.type==='formal'){
            const pkg = bookingPackage;
            if(!pkg) throw Error('关联正课课时包不存在，未执行拒绝');
            const pendingBefore=Number(pkg.pendingLessons||0),remainingBefore=Number(pkg.remainingLessons||0);
            if(pendingBefore<1) throw Error('正课待确认课时账目异常，已停止拒绝操作');
            await tx.collection('packages').doc(b.packageId).update({data:{pendingLessons:pendingBefore-1,remainingLessons:remainingBefore+1,operationHistory:[...(pkg.operationHistory||[]),{action:'teacher_reject_formal_refund',bookingId,by:currentTeacher._id,at:nowIso,pendingBefore,pendingAfter:pendingBefore-1,remainingBefore,remainingAfter:remainingBefore+1,dataMode:mode}],updatedAt:nowIso}});
            restoredEntitlement='formal_credit';
          } else if(b.type==='trial'){
            const userRef=tx.collection('users').doc(b.studentId);
            await userRef.update({data:{trialUsedCount:Math.max(0,Number(student.trialUsedCount||0)-1),trialQuota:Number(student.trialQuota||0)+1,trialQuotaHistory:[...(student.trialQuotaHistory||[]).slice(-49),{action:'teacher_reject_trial_refund',delta:1,bookingId,by:currentTeacher._id,at:nowIso,dataMode:mode}],updatedAt:nowIso}});
            restoredEntitlement='trial_quota';
          } else if(b.type==='comp_trial'){
            const userRef=tx.collection('users').doc(b.studentId);
            await userRef.update({data:{compTrialQuota:Number(student.compTrialQuota||0)+1,compTrialQuotaHistory:[...(student.compTrialQuotaHistory||[]).slice(-49),{action:'teacher_reject_comp_trial_refund',delta:1,bookingId,by:currentTeacher._id,at:nowIso,dataMode:mode}],updatedAt:nowIso}});
            restoredEntitlement='comp_trial_quota';
          } else if(b.type==='management_gift'){
            const userRef=tx.collection('users').doc(b.studentId);
            await userRef.update({data:{managementGiftQuota:Number(student.managementGiftQuota||0)+1,managementGiftHistory:[...(student.managementGiftHistory||[]).slice(-49),{action:'teacher_reject_management_gift_refund',delta:1,bookingId,by:currentTeacher._id,at:nowIso,dataMode:mode}],updatedAt:nowIso}});
            restoredEntitlement='management_gift_quota';
          } else {
            throw Error('该预约类型暂无安全的权益退回规则，未执行拒绝操作');
          }
          await ref.update({data:{status:'teacher_rejected',rejectionReason:reason,rejectedAt:nowIso,rejectedBy:currentTeacher._id,rejectionEntitlementRestored:restoredEntitlement,operationHistory:[...(b.operationHistory||[]),{action:'teacher_reject',by:currentTeacher._id,at:nowIso,fromStatus:b.status,reason,restoredEntitlement,dataMode:mode}],updatedAt:nowIso}});
          return 'rejected';
        }
        if(decision==='reschedule'&&newScheduledAt){
          if(!['pending_teacher','confirmed'].includes(b.status)) throw Error('当前订单状态不支持改期');
          await ref.update({data:{scheduledAt:newScheduledAt,meetingNote:meetingNote||b.meetingNote,operationHistory:[...(b.operationHistory||[]),{action:'teacher_reschedule',by:currentTeacher._id,at:nowIso,fromStatus:b.status,scheduledAt:newScheduledAt,dataMode:mode}],updatedAt:nowIso}});
          return 'rescheduled';
        }
        return '';
      });
      if(result==='accepted') return {ok:true,message:'已接课'};
      if(result==='rejected') return {ok:true,message:'已拒绝预约，相关预约权益已退回'};
      if(result==='rescheduled') return {ok:true,message:'已更新改期时间'};
      return {ok:false,message:'参数不完整'};
    }

    if (action === 'submitLessonLog') {
      const mode = isPreviewAdmin ? previewMode : 'real';
      if (isPreviewAdmin && (!canWritePreview || mode !== 'demo')) {
        return { ok: false, message: '当前为管理员预览模式，仅支持查看' };
      }
      const { bookingId, lessonLog } = event;
      const result = await lessonFlow.submit(bookingId, teacher._id, lessonLog, nowIso, mode, teacherOwner && teacherOwner._id);
      return { ok: true, ...result, message: '回执已提交，等待管理员审核' };
    }
    if (action === 'submitLessonLogLegacyDisabled') {
      return { ok: false, message: '旧版回执入口已停用，请使用新版审核流程' };
      if (isPreviewAdmin) {
        return { ok: false, message: '当前为管理员预览模式，仅支持查看' };
      }
      const { bookingId, lessonLog } = event;
      const bRes = await db.collection('bookings').doc(bookingId).get();
      const b = bRes.data;
      if (!b || b.teacherId !== teacher._id) {
        return { ok: false, message: '订单不存在或无权操作' };
      }
      if (!lessonLog || !lessonLog.knowledgePoints || !lessonLog.replayLink) {
        return { ok: false, message: '请填写知识点与腾讯会议回放链接' };
      }
      await db.collection('bookings').doc(bookingId).update({
        data: {
          status: 'pending_confirm',
          lessonLog,
          submittedAt: nowIso,
          updatedAt: nowIso
        }
      });
      return { ok: true, message: '课堂记录回执已提交，学生确认或满 48 小时将自动完结' };
    }

    if (action === 'createCourtesyLesson') {
      const mode = isPreviewAdmin ? previewMode : 'real';
      if (isPreviewAdmin && (!canWritePreview || mode !== 'demo')) return { ok: false, message: '管理员预览模式不可提交' };
      const { studentId, subject, durationHours, scheduledAt, lessonLog } = event;
      const lessonType = 'teacher_gift';
      if (!studentId) return { ok: false, message: '非正课回执必须绑定学员' };
      const hrs = Number(durationHours || 1);
      if (!(hrs > 0)) return { ok: false, message: '课时长度无效' };
      const normalizedLog=normalizeLessonReceipt(lessonLog);
      const requestId = cleanStr(event.requestId, 100);
      if (!/^[A-Za-z0-9_-]{8,100}$/.test(requestId)) return { ok: false, message: '缺少有效请求标识，请刷新后重试' };
      const normalizedSubject = cleanStr(subject || '学科答疑', 60);
      const requestFingerprint = crypto.createHash('sha256').update(stableStringify({
        teacherId: teacher._id,
        studentId,
        subject: normalizedSubject,
        durationHours: hrs,
        scheduledAt: String(scheduledAt || ''),
        lessonLog: normalizedLog
      })).digest('hex');
      const due = new Date(Date.parse(nowIso) + 86400000).toISOString();
      const bookingId = await db.runTransaction(async tx => {
        const bookingRef = tx.collection('bookings').doc(requestId);
        const existingResult = await bookingRef.get();
        const existing = existingResult.data;
        if (existing) {
          if (!isRecordForMode(existing, mode)) throw Error('请求标识已存在于其他或未分类数据模式，已拒绝复用');
          await assertStudentForMode(tx, studentId, mode);
          const currentTeacher = await assertTeacherForMode(tx, teacher._id, mode, teacherOwner && teacherOwner._id);
          if (existing.teacherId !== currentTeacher._id || existing.studentId !== studentId) throw Error('请求标识已被占用');
          const sameLegacyPayload = existing.subject === normalizedSubject
            && Number(existing.durationHours || 1) === hrs
            && (!scheduledAt || existing.scheduledAt === scheduledAt)
            && stableStringify(existing.lessonLog || {}) === stableStringify(normalizedLog);
          if (existing.requestFingerprint
            ? existing.requestFingerprint !== requestFingerprint
            : !sameLegacyPayload) throw Error('请求标识已被占用');
          return requestId;
        }

        const currentStudent = await assertStudentForMode(tx, studentId, mode);
        const currentTeacher = await assertTeacherForMode(tx, teacher._id, mode, teacherOwner && teacherOwner._id);
        const teacherRef = tx.collection('teachers').doc(currentTeacher._id);
        const giftQuota = Number(currentTeacher.teacherGiftQuota || 0);
        const giftUsed = Number(currentTeacher.teacherGiftUsed || 0);
        if (giftQuota < 1) throw Error('老师赠课额度不足，请联系管理员发放额度');

        await bookingRef.set({ data: {
          ...getModeMarker(mode),
          clientRequestId: requestId,
          requestFingerprint,
          studentId,
          studentName: currentStudent.name || '学员',
          teacherId: currentTeacher._id,
          teacherName: currentTeacher.name,
          packageId: '',
          subject: normalizedSubject,
          type: lessonType,
          lessonTag: lessonType,
          status: 'pending_review',
          scheduledAt: scheduledAt || nowIso,
          durationHours: hrs,
          lessonLog:normalizedLog,
          lessonLogVersion: 1,
          operationHistory: [{ action: 'teacher_submit', by: currentTeacher._id, at: nowIso, version: 1, requestId, dataMode: mode }],
          submittedAt: nowIso,
          reviewDeadlineAt: due,
          createdAt: nowIso,
          updatedAt: nowIso
        }});
        await tx.collection('lesson_log_versions').add({ data: {
          ...getModeMarker(mode),
          bookingId: requestId,
          version: 1,
          lessonLog:normalizedLog,
          submittedAt: nowIso,
          submittedBy: currentTeacher._id,
          createdAt: nowIso
        }});
        await teacherRef.update({ data: {
          teacherGiftQuota: giftQuota - 1,
          teacherGiftUsed: giftUsed + 1,
          teacherGiftHistory: [...(currentTeacher.teacherGiftHistory || []).slice(-49), {
            action: 'consume',
            delta: 1,
            studentId,
            bookingId: requestId,
            requestId,
            at: nowIso,
            remaining: giftQuota - 1,
            dataMode: mode
          }],
          updatedAt: nowIso
        }});
        return requestId;
      });
      return { ok: true, bookingId, reviewDeadlineAt: due, message: '非正课回执已提交审核，仅统计课程数量，不扣正课课时' };
    }

    if (action === 'createCourtesyLessonLegacyDisabled') {
      return { ok: false, message: '旧版非正课入口已停用' };
      if (isPreviewAdmin) {
        return { ok: false, message: '当前为管理员预览模式，仅支持查看' };
      }
      const { studentId, studentName, subject, durationHours, scheduledAt, lessonLog } = event;
      const hrs = Number(durationHours || 1);
      const used = Number(teacher.courtesyUsedHours || 0);
      const limit = Number(teacher.courtesyQuotaHours || 3);
      if (hrs <= 0 || used + hrs > limit) {
        return { ok: false, message: `超出客情补偿赠送额度（剩余 ${Math.max(0, limit - used)} 小时）` };
      }
      if (!lessonLog || !lessonLog.knowledgePoints || !lessonLog.replayLink) {
        return { ok: false, message: '客情补偿同样需要填写结构化课堂记录与回放链接' };
      }
      await db.collection('teachers').doc(teacher._id).update({
        data: { courtesyUsedHours: _.inc(hrs), updatedAt: nowIso }
      });
      const bAdd = await db.collection('bookings').add({
        data: {isDemo:false,dataOrigin:'real',
          studentId: studentId || '',
          studentName: studentName || '客情学员',
          teacherId: teacher._id,
          teacherName: teacher.name,
          packageId: '',
          subject: subject || '学科答疑',
          type: 'courtesy',
          status: 'pending_confirm',
          scheduledAt: scheduledAt || nowIso,
          durationHours: hrs,
          meetingNote: '老师客情补偿赠送（不计入试课转化率）',
          lessonLog,
          submittedAt: nowIso,
          confirmedAt: '',
          cancelledAt: '',
          cancelReason: '',
          createdAt: nowIso,
          updatedAt: nowIso
        }
      });
      return { ok: true, bookingId: bAdd._id, message: '已提交客情补偿记录（非正课仅统计数量，不进行任何费用结算）' };
    }

    return { ok: false, message: '未知 teacher 操作' };
  } catch (err) {
    console.error('[teacher] error', err);
    return { ok: false, message: err.message || '服务异常' };
  }
};
