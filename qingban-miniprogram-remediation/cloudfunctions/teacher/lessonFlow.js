const cloud=require('wx-server-sdk');cloud.init({env:cloud.DYNAMIC_CURRENT_ENV});const db=cloud.database();
const { isDemoRecord, isRecordForMode } = require('./dataIsolation');

async function assertOperationalBooking(tx, booking, mode = 'real', expectedTeacherOwnerId) {
  if (!isRecordForMode(booking, mode)) throw Error('课程记录不属于当前数据模式，已停止教师业务操作');
  if (!booking.studentId || !booking.teacherId) throw Error('课程缺少学员或教师关联，已停止操作');
  const studentRes = await tx.collection('users').doc(booking.studentId).get();
  const student = studentRes.data;
  if (!student || student.role !== 'student' || !isRecordForMode(student, mode)) {
    throw Error('关联学员不存在、数据模式不匹配或账号类型不正确');
  }
  const teacherRes = await tx.collection('teachers').doc(booking.teacherId).get();
  const teacher = teacherRes.data;
  if (!teacher || !teacher.userId || !isRecordForMode(teacher, mode) ||
      (expectedTeacherOwnerId && teacher.userId !== expectedTeacherOwnerId)) {
    throw Error('关联教师不存在、数据模式不匹配或归属不一致');
  }
  const ownerRes = await tx.collection('users').doc(teacher.userId).get();
  const owner = ownerRes.data;
  if (!owner || owner.role !== 'teacher' || owner.teacherId !== teacher._id || !isRecordForMode(owner, mode)) {
    throw Error('关联教师账号不匹配或数据模式不匹配');
  }
  if (booking.packageId) {
    const packageRes = await tx.collection('packages').doc(booking.packageId).get();
    const pkg = packageRes.data;
    if (!pkg || !isRecordForMode(pkg, mode) || pkg.studentId !== booking.studentId || pkg.teacherId !== booking.teacherId) {
      throw Error('关联课时包不存在、数据模式不匹配或归属不匹配');
    }
  } else if (booking.type === 'formal') {
    throw Error('正课记录缺少关联课时包，已停止操作');
  }
  return { student, teacher, owner };
}

function getModeMarker(mode) {
  return mode === 'demo'
    ? { isDemo: true, dataOrigin: 'demo' }
    : { isDemo: false, dataOrigin: 'real' };
}

async function submit(id, tid, log, now, mode = 'real', expectedTeacherOwnerId) {
  if (!['real', 'demo'].includes(mode)) throw Error('无效的数据模式');
  const modeMarker = getModeMarker(mode);
  return db.runTransaction(async tx => {
    const ref = tx.collection('bookings').doc(id);
    const result = await ref.get();
    const booking = result.data;
    if (!booking || booking.teacherId !== tid) throw Error('订单不存在或无权操作');
    await assertOperationalBooking(tx, booking, mode, expectedTeacherOwnerId);
    if (!['confirmed', 'revision_required'].includes(booking.status)) throw Error('当前状态不允许提交回执');
    if (!log || !String(log.knowledgePoints || '').trim() || !String(log.replayLink || '').trim()) {
      throw Error('请填写知识点与回放链接');
    }
    const link = String(log.replayLink).trim();
    if (link.length > 600 || !(link.indexOf('https://') === 0 || link.indexOf('http://') === 0 || link.indexOf('cloud://') === 0)) {
      throw Error('回放链接必须是有效的HTTPS或云存储链接');
    }
    const version = Number(booking.lessonLogVersion || 0) + 1;
    if (!booking.lessonLogVersion && booking.lessonLog) {
      await tx.collection('lesson_log_versions').add({
        data: { ...modeMarker, bookingId: id, version: 0, lessonLog: booking.lessonLog, submittedAt: booking.submittedAt || booking.createdAt || now, submittedBy: 'legacy', legacy: true, createdAt: now }
      });
    }
    const reviewDeadlineAt = new Date(Date.parse(now) + 86400000).toISOString();
    await tx.collection('lesson_log_versions').add({
      data: { ...modeMarker, bookingId: id, version, lessonLog: log, submittedAt: now, submittedBy: tid, previousStatus: booking.status, createdAt: now }
    });
    await ref.update({
      data: {
        status: 'pending_review',
        lessonLog: log,
        lessonLogVersion: version,
        submittedAt: now,
        reviewDeadlineAt,
        reviewedAt: '',
        reviewSource: '',
        reviewReason: '',
        releasedAt: '',
        parentDeadlineAt: '',
        confirmedAt: '',
        confirmSource: '',
        autoConfirmed: false,
        operationHistory: [...(booking.operationHistory || []), { action: 'teacher_submit', by: tid, at: now, version, fromStatus: booking.status, dataMode: mode }],
        updatedAt: now
      }
    });
    return { version, reviewDeadlineAt };
  });
}
async function review(id,decision,reason,admin,now){return db.runTransaction(async tx=>{const ref=tx.collection('bookings').doc(id),r=await ref.get(),b=r.data;if(!b||b.status!=='pending_review')throw Error('该回执已处理或不在待审核状态');await assertOperationalBooking(tx,b);const reviewDue=Date.parse(b.reviewDeadlineAt||new Date(Date.parse(b.submittedAt)+86400000).toISOString());if(!Number.isFinite(reviewDue))throw Error('审核期限无效，无法处理');if(reviewDue<=Date.parse(now)){const parentDue=new Date(Date.parse(now)+172800000).toISOString();await ref.update({data:{status:'pending_parent_confirm',reviewedAt:now,reviewSource:'auto',reviewReason:'',releasedAt:now,parentDeadlineAt:parentDue,operationHistory:[...(b.operationHistory||[]),{action:'auto_release',by:'system',at:now}],updatedAt:now}});return{status:'pending_parent_confirm',autoReleased:true,parentDeadlineAt:parentDue};}if(decision==='approve'){const due=new Date(Date.parse(now)+172800000).toISOString();await ref.update({data:{status:'pending_parent_confirm',reviewedAt:now,reviewSource:'admin',reviewedBy:admin,reviewReason:'',releasedAt:now,parentDeadlineAt:due,operationHistory:[...(b.operationHistory||[]),{action:'admin_approve',by:admin,at:now}],updatedAt:now}});return{status:'pending_parent_confirm',parentDeadlineAt:due};}if(decision==='reject'){if(!String(reason||'').trim())throw Error('驳回时必须填写修改意见');await ref.update({data:{status:'revision_required',reviewedAt:now,reviewSource:'admin',reviewedBy:admin,reviewReason:String(reason).trim().slice(0,500),operationHistory:[...(b.operationHistory||[]),{action:'admin_reject',by:admin,at:now,reason:String(reason).trim().slice(0,500)}],updatedAt:now}});return{status:'revision_required'};}throw Error('审核操作无效');});}
async function releaseExpired(id,now){return db.runTransaction(async tx=>{const ref=tx.collection('bookings').doc(id),r=await ref.get(),b=r.data;if(!b||b.status!=='pending_review')return false;try{await assertOperationalBooking(tx,b);}catch(error){console.warn('[lessonFlow] skip non-operational booking',id,error.message);return false;}const due=Date.parse(b.reviewDeadlineAt||new Date(Date.parse(b.submittedAt)+86400000).toISOString());if(!Number.isFinite(due)||due>Date.parse(now))return false;const parentDue=new Date(Date.parse(now)+172800000).toISOString();await ref.update({data:{status:'pending_parent_confirm',reviewedAt:now,reviewSource:'auto',releasedAt:now,parentDeadlineAt:parentDue,operationHistory:[...(b.operationHistory||[]),{action:'auto_release',at:now}],updatedAt:now}});return true;});}
async function complete(id,source,now,studentId){return db.runTransaction(async tx=>{const ref=tx.collection('bookings').doc(id),r=await ref.get(),b=r.data;if(!b||!['pending_parent_confirm','pending_confirm'].includes(b.status))return false;await assertOperationalBooking(tx,b);if(source==='parent'&&b.studentId!==studentId)throw Error('订单不存在或无权操作');if(source==='parent'){const due=Date.parse(b.parentDeadlineAt||new Date(Date.parse(b.releasedAt||b.submittedAt)+172800000).toISOString());if(!Number.isFinite(due)||due<=Date.parse(now))throw Error('家长确认期限已过');}if(source==='auto'){const due=Date.parse(b.parentDeadlineAt||new Date(Date.parse(b.releasedAt||b.submittedAt)+172800000).toISOString());if(!Number.isFinite(due)||due>Date.parse(now))return false;}if(b.type==='formal'&&!b.packageId)throw Error('正课记录缺少关联课时包，不能完成消课');if(b.type==='formal'&&b.packageId){const p=tx.collection('packages').doc(b.packageId),pr=await p.get(),pkg=pr.data;if(!pkg)throw Error('关联正课课时包不存在');const pendingBefore=Number(pkg.pendingLessons||0),usedBefore=Number(pkg.usedLessons||0),pendingAfter=Math.max(0,pendingBefore-1),usedAfter=usedBefore+1;await p.update({data:{pendingLessons:pendingAfter,usedLessons:usedAfter,operationHistory:[...(pkg.operationHistory||[]),{action:source==='auto'?'auto_complete_formal':'parent_confirm_formal',bookingId:id,by:studentId||'system',at:now,pendingBefore,pendingAfter,usedBefore,usedAfter}],updatedAt:now}});}await ref.update({data:{status:'completed',confirmedAt:now,confirmSource:source,autoConfirmed:source==='auto',operationHistory:[...(b.operationHistory||[]),{action:source==='auto'?'auto_complete':'parent_confirm',by:studentId||'system',at:now}],updatedAt:now}});return true;});}
async function voidLesson(id,reason,admin,now,restoreFormalCredit){return db.runTransaction(async tx=>{const ref=tx.collection("bookings").doc(id),r=await ref.get(),b=r.data;if(!b||!["pending_review","revision_required","pending_parent_confirm","pending_confirm","recalled"].includes(b.status))throw Error("仅未完成回执可作废，已完成记录须走更正");await assertOperationalBooking(tx,b);const memo=String(reason||"").trim();if(!memo)throw Error("作废必须填写原因");if(["trial","comp_trial","management_gift"].includes(b.type)&&!b.studentId)throw Error("非正课记录缺少学员关联，不能作废");if(b.type==="teacher_gift"&&(!b.studentId||!b.teacherId))throw Error("老师赠课记录缺少学员或教师关联，不能作废");let restored=false;if(b.type==="formal"&&!b.packageId)throw Error("正课记录缺少关联课时包，不能作废");if(b.type==="formal"&&b.packageId){if(typeof restoreFormalCredit!=="boolean")throw Error("请明确选择是否恢复正课课时");const p=tx.collection("packages").doc(b.packageId),pr=await p.get(),pkg=pr.data;if(!pkg)throw Error("关联课时包不存在");const patch={pendingLessons:Math.max(0,Number(pkg.pendingLessons||0)-1),updatedAt:now};if(restoreFormalCredit){patch.remainingLessons=Number(pkg.remainingLessons||0)+1;restored=true;}else{patch.usedLessons=Number(pkg.usedLessons||0)+1;}await p.update({data:patch});}if(b.type==="trial"&&b.studentId){const ur=tx.collection("users").doc(b.studentId),urx=await ur.get(),u=urx.data||{};await ur.update({data:{trialUsedCount:Math.max(0,Number(u.trialUsedCount||0)-1),trialQuota:Number(u.trialQuota||0)+1,updatedAt:now}});}if(b.type==="comp_trial"&&b.studentId){const ur=tx.collection("users").doc(b.studentId),urx=await ur.get(),u=urx.data||{};await ur.update({data:{compTrialQuota:Number(u.compTrialQuota||0)+1,updatedAt:now}});}if(b.type==="teacher_gift"&&b.teacherId){const tr=tx.collection("teachers").doc(b.teacherId),tres=await tr.get(),t=tres.data;if(!t)throw Error("关联教师不存在，无法退回老师赠课额度");await tr.update({data:{teacherGiftQuota:Number(t.teacherGiftQuota||0)+1,teacherGiftUsed:Math.max(0,Number(t.teacherGiftUsed||0)-1),teacherGiftHistory:[...(t.teacherGiftHistory||[]).slice(-49),{action:"refund_void",bookingId:id,at:now,remaining:Number(t.teacherGiftQuota||0)+1}],updatedAt:now}});}if(b.type==="management_gift"&&b.studentId){const ur=tx.collection("users").doc(b.studentId),ures=await ur.get(),u=ures.data;if(!u)throw Error("关联学员不存在，无法退回管理赠课额度");await ur.update({data:{managementGiftQuota:Number(u.managementGiftQuota||0)+1,updatedAt:now}});}await ref.update({data:{status:"voided",voidedAt:now,voidReason:memo.slice(0,500),voidedBy:admin,formalCreditRestored:restored,operationHistory:[...(b.operationHistory||[]),{action:"admin_void",by:admin,at:now,reason:memo.slice(0,500),formalCreditRestored:restored}],updatedAt:now}});return{formalCreditRestored:restored};});}
async function correctCompleted(id,correctedLessonLog,reason,admin,now){return db.runTransaction(async tx=>{const ref=tx.collection("bookings").doc(id),r=await ref.get(),b=r.data;if(!b||b.status!=="completed")throw Error("仅已完成课程可以更正");await assertOperationalBooking(tx,b);if(b.correctionReplacementId)throw Error("该课程已更正过，请从最新更正记录继续处理");const memo=String(reason||"").trim();if(!memo)throw Error("更正必须填写原因");const log=correctedLessonLog&&typeof correctedLessonLog==="object"?correctedLessonLog:(b.lessonLog||{});if(!String(log.knowledgePoints||"").trim()||!String(log.replayLink||"").trim())throw Error("更正记录必须保留知识点和回放链接");const base={...b};delete base._id;delete base._openid;delete base.correctionReplacementId;const add=await tx.collection("bookings").add({data:{...base,status:"completed",lessonLog:log,lessonLogVersion:1,correctionOfBookingId:id,correctionReason:memo.slice(0,500),correctedAt:now,confirmSource:"admin_correction",confirmedAt:now,autoConfirmed:false,operationHistory:[{action:"admin_correction_created",by:admin,at:now,sourceBookingId:id,reason:memo.slice(0,500)}],createdAt:now,updatedAt:now}});await tx.collection("lesson_log_versions").add({data:{isDemo:false,dataOrigin:'real',bookingId:add._id,version:1,lessonLog:log,submittedAt:now,submittedBy:admin,correction:true,createdAt:now}});await ref.update({data:{status:"reversed",correctionReplacementId:add._id,reversedAt:now,reversedBy:admin,reversalReason:memo.slice(0,500),operationHistory:[...(b.operationHistory||[]),{action:"admin_reverse_for_correction",by:admin,at:now,reason:memo.slice(0,500),replacementBookingId:add._id}],updatedAt:now}});return{replacementBookingId:add._id};});}
async function recall(id,reason,admin,now){return db.runTransaction(async tx=>{const ref=tx.collection('bookings').doc(id),r=await ref.get(),b=r.data;if(!b||b.status!=='pending_parent_confirm'&&b.status!=='pending_confirm')throw Error('仅已放行且家长未确认的回执可追回');await assertOperationalBooking(tx,b);if(!String(reason||'').trim())throw Error('追回必须填写原因');const due=new Date(Date.parse(now)+86400000).toISOString();await ref.update({data:{status:'pending_review',recalledAt:now,recallReason:String(reason).trim().slice(0,500),recalledBy:admin,reviewDeadlineAt:due,reviewedAt:'',reviewSource:'',releasedAt:'',parentDeadlineAt:'',operationHistory:[...(b.operationHistory||[]),{action:'admin_recall',by:admin,at:now,reason:String(reason).trim().slice(0,500)}],updatedAt:now}});return true;});}
module.exports={submit,review,releaseExpired,complete,voidLesson,correctCompleted,recall};
