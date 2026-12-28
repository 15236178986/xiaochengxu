const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const { isRecordForMode } = require('./dataIsolation');

function isDemoRecord(row) {
  if (!row || row.isDemo === false || row.dataOrigin === 'real') return false;
  return row.isDemo === true || row.isExample === true || row.isTest === true || row.dataOrigin === 'demo';
}

async function assertOperationalBooking(tx, booking, mode = 'real') {
  if (!isRecordForMode(booking, mode)) throw Error('课程记录不属于当前数据模式，已停止学员业务操作');
  if (!booking.studentId || !booking.teacherId) throw Error('课程缺少学员或教师关联，已停止操作');
  const studentRes = await tx.collection('users').doc(booking.studentId).get();
  const student = studentRes.data;
  if (!student || student.role !== 'student' || !isRecordForMode(student, mode)) {
    throw Error('关联学员不存在、数据模式不匹配或账号类型不正确');
  }
  const teacherRes = await tx.collection('teachers').doc(booking.teacherId).get();
  const teacher = teacherRes.data;
  if (!teacher || !teacher.userId || !isRecordForMode(teacher, mode)) {
    throw Error('关联教师不存在或数据模式不匹配');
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
}

async function submit(id, tid, log, now) {
  return db.runTransaction(async tx => {
    const ref = tx.collection('bookings').doc(id);
    const result = await ref.get();
    const booking = result.data;
    if (!booking || booking.teacherId !== tid) throw Error('订单不存在或无权操作');
    await assertOperationalBooking(tx, booking);
    if (!['confirmed', 'revision_required'].includes(booking.status)) {
      throw Error('当前状态不允许提交回执');
    }
    if (!log || !String(log.knowledgePoints || '').trim() || !String(log.replayLink || '').trim()) {
      throw Error('请填写知识点与回放链接');
    }
    const link = String(log.replayLink).trim();
    if (link.length > 600 || !(link.startsWith('https://') || link.startsWith('http://') || link.startsWith('cloud://'))) {
      throw Error('回放链接必须是有效的HTTPS或云存储链接');
    }
    const version = Number(booking.lessonLogVersion || 0) + 1;
    if (!booking.lessonLogVersion && booking.lessonLog) {
      await tx.collection('lesson_log_versions').add({ data: {
        bookingId: id, version: 0, lessonLog: booking.lessonLog,
        submittedAt: booking.submittedAt || booking.createdAt || now,
        submittedBy: 'legacy', legacy: true, isDemo: false, dataOrigin: 'real', createdAt: now
      }});
    }
    const deadline = new Date(Date.parse(now) + 86400000).toISOString();
    await tx.collection('lesson_log_versions').add({ data: {
      bookingId: id, version, lessonLog: log, submittedAt: now,
      submittedBy: tid, previousStatus: booking.status,
      isDemo: false, dataOrigin: 'real', createdAt: now
    }});
    await ref.update({ data: {
      status: 'pending_review', lessonLog: log, lessonLogVersion: version,
      submittedAt: now, reviewDeadlineAt: deadline, reviewedAt: '',
      reviewSource: '', reviewReason: '', releasedAt: '', parentDeadlineAt: '',
      confirmedAt: '', confirmSource: '', autoConfirmed: false,
      operationHistory: [...(booking.operationHistory || []), {
        action: 'teacher_submit', by: tid, at: now, version, fromStatus: booking.status
      }],
      updatedAt: now
    }});
    return { version, reviewDeadlineAt: deadline };
  });
}

async function review(id, decision, reason, admin, now) {
  return db.runTransaction(async tx => {
    const ref = tx.collection('bookings').doc(id);
    const result = await ref.get();
    const booking = result.data;
    if (!booking || booking.status !== 'pending_review') throw Error('该回执已处理或不在待审核状态');
    await assertOperationalBooking(tx, booking);
    if (decision === 'approve') {
      const deadline = new Date(Date.parse(now) + 172800000).toISOString();
      await ref.update({ data: {
        status: 'pending_parent_confirm', reviewedAt: now, reviewSource: 'admin',
        reviewedBy: admin, reviewReason: '', releasedAt: now, parentDeadlineAt: deadline,
        operationHistory: [...(booking.operationHistory || []), { action: 'admin_approve', by: admin, at: now }],
        updatedAt: now
      }});
      return { status: 'pending_parent_confirm', parentDeadlineAt: deadline };
    }
    if (decision === 'reject') {
      const memo = String(reason || '').trim();
      if (!memo) throw Error('驳回时必须填写修改意见');
      await ref.update({ data: {
        status: 'revision_required', reviewedAt: now, reviewSource: 'admin',
        reviewedBy: admin, reviewReason: memo.slice(0, 500),
        operationHistory: [...(booking.operationHistory || []), { action: 'admin_reject', by: admin, at: now, reason: memo.slice(0, 500) }],
        updatedAt: now
      }});
      return { status: 'revision_required' };
    }
    throw Error('审核操作无效');
  });
}

async function releaseExpired(id, now) {
  return db.runTransaction(async tx => {
    const ref = tx.collection('bookings').doc(id);
    const result = await ref.get();
    const booking = result.data;
    if (!booking || booking.status !== 'pending_review') return false;
    try { await assertOperationalBooking(tx, booking); }
    catch (error) {
      console.warn('[student lessonFlow] skip non-operational booking', id, error.message);
      return false;
    }
    const deadline = Date.parse(booking.reviewDeadlineAt || new Date(Date.parse(booking.submittedAt) + 86400000).toISOString());
    if (!Number.isFinite(deadline) || deadline > Date.parse(now)) return false;
    const parentDeadline = new Date(Date.parse(now) + 172800000).toISOString();
    await ref.update({ data: {
      status: 'pending_parent_confirm', reviewedAt: now, reviewSource: 'auto',
      releasedAt: now, parentDeadlineAt: parentDeadline,
      operationHistory: [...(booking.operationHistory || []), { action: 'auto_release', at: now }],
      updatedAt: now
    }});
    return true;
  });
}

async function complete(id, source, now, studentId, mode = 'real') {
  return db.runTransaction(async tx => {
    const ref = tx.collection('bookings').doc(id);
    const result = await ref.get();
    const booking = result.data;
    if (!booking || !['pending_parent_confirm', 'pending_confirm'].includes(booking.status)) return false;
    await assertOperationalBooking(tx, booking, mode);
    if (source === 'parent' && booking.studentId !== studentId) throw Error('订单不存在或无权操作');
    const deadline = Date.parse(booking.parentDeadlineAt || new Date(Date.parse(booking.releasedAt || booking.submittedAt) + 172800000).toISOString());
    if (source === 'parent' && (!Number.isFinite(deadline) || deadline <= Date.parse(now))) {
      throw Error('家长确认期限已过或无效，不能手动确认消课');
    }
    if (source === 'auto' && (!Number.isFinite(deadline) || deadline > Date.parse(now))) return false;
    if (booking.type === 'formal' && booking.packageId) {
      const packageRef = tx.collection('packages').doc(booking.packageId);
      const packageResult = await packageRef.get();
      const pkg = packageResult.data;
      if (!pkg || !isRecordForMode(pkg, mode) || pkg.studentId !== booking.studentId || pkg.teacherId !== booking.teacherId) {
        throw Error('关联正课课时包不存在或归属不匹配');
      }
      const pendingBefore = Number(pkg.pendingLessons || 0);
      const usedBefore = Number(pkg.usedLessons || 0);
      const pendingAfter = Math.max(0, pendingBefore - 1);
      const usedAfter = usedBefore + 1;
      await packageRef.update({ data: {
        pendingLessons: pendingAfter,
        usedLessons: usedAfter,
        operationHistory: [...(pkg.operationHistory || []), {
          action: source === 'auto' ? 'auto_complete_formal' : 'parent_confirm_formal',
          bookingId: id, by: studentId || 'system', at: now,
          pendingBefore, pendingAfter, usedBefore, usedAfter, dataMode: mode
        }],
        updatedAt: now
      }});
    }
    await ref.update({ data: {
      status: 'completed', confirmedAt: now, confirmSource: source,
      autoConfirmed: source === 'auto',
      operationHistory: [...(booking.operationHistory || []), {
        action: source === 'auto' ? 'auto_complete' : 'parent_confirm',
        by: studentId || 'system', at: now, dataMode: mode
      }],
      updatedAt: now
    }});
    return true;
  });
}

async function voidLesson(id, reason, admin, now, restoreFormalCredit) {
  return db.runTransaction(async tx => {
    const ref = tx.collection('bookings').doc(id);
    const result = await ref.get();
    const booking = result.data;
    if (!booking || !['pending_review', 'revision_required', 'pending_parent_confirm', 'pending_confirm', 'recalled'].includes(booking.status)) {
      throw Error('仅未完成回执可作废，已完成记录须走更正');
    }
    await assertOperationalBooking(tx, booking);
    const memo = String(reason || '').trim();
    if (!memo) throw Error('作废必须填写原因');
    let restored = false;
    if (booking.type === 'formal' && booking.packageId) {
      if (typeof restoreFormalCredit !== 'boolean') throw Error('请明确选择是否恢复正课课时');
      const packageRef = tx.collection('packages').doc(booking.packageId);
      const packageResult = await packageRef.get();
      const pkg = packageResult.data;
      if (!pkg) throw Error('关联课时包不存在');
      const patch = { pendingLessons: Math.max(0, Number(pkg.pendingLessons || 0) - 1), updatedAt: now };
      if (restoreFormalCredit) {
        patch.remainingLessons = Number(pkg.remainingLessons || 0) + 1;
        restored = true;
      } else {
        patch.usedLessons = Number(pkg.usedLessons || 0) + 1;
      }
      await packageRef.update({ data: patch });
    }
    if (booking.type === 'trial' && booking.studentId) {
      const userRef = tx.collection('users').doc(booking.studentId);
      const userResult = await userRef.get();
      const user = userResult.data || {};
      await userRef.update({ data: {
        trialUsedCount: Math.max(0, Number(user.trialUsedCount || 0) - 1),
        trialQuota: Number(user.trialQuota || 0) + 1,
        updatedAt: now
      }});
    }
    if (booking.type === 'comp_trial' && booking.studentId) {
      const userRef = tx.collection('users').doc(booking.studentId);
      const userResult = await userRef.get();
      const user = userResult.data || {};
      await userRef.update({ data: { compTrialQuota: Number(user.compTrialQuota || 0) + 1, updatedAt: now }});
    }
    if (booking.type === 'management_gift' && booking.studentId) {
      const userRef = tx.collection('users').doc(booking.studentId);
      const userResult = await userRef.get();
      const user = userResult.data;
      if (!user || isDemoRecord(user)) throw Error('关联学员不存在或属于示例数据，无法退回管理赠课额度');
      await userRef.update({ data: { managementGiftQuota: Number(user.managementGiftQuota || 0) + 1, updatedAt: now }});
    }
    await ref.update({ data: {
      status: 'voided', voidedAt: now, voidReason: memo.slice(0, 500),
      voidedBy: admin, formalCreditRestored: restored,
      operationHistory: [...(booking.operationHistory || []), {
        action: 'admin_void', by: admin, at: now, reason: memo.slice(0, 500),
        formalCreditRestored: restored
      }],
      updatedAt: now
    }});
    return { formalCreditRestored: restored };
  });
}

async function correctCompleted(id, correctedLessonLog, reason, admin, now) {
  return db.runTransaction(async tx => {
    const ref = tx.collection('bookings').doc(id);
    const result = await ref.get();
    const booking = result.data;
    if (!booking || booking.status !== 'completed') throw Error('仅已完成课程可以更正');
    await assertOperationalBooking(tx, booking);
    if (booking.correctionReplacementId) throw Error('该课程已更正过，请从最新更正记录继续处理');
    const memo = String(reason || '').trim();
    if (!memo) throw Error('更正必须填写原因');
    const log = correctedLessonLog && typeof correctedLessonLog === 'object' ? correctedLessonLog : (booking.lessonLog || {});
    if (!String(log.knowledgePoints || '').trim() || !String(log.replayLink || '').trim()) {
      throw Error('更正记录必须保留知识点和回放链接');
    }
    const base = { ...booking };
    delete base._id;
    delete base._openid;
    delete base.correctionReplacementId;
    const replacement = await tx.collection('bookings').add({ data: {
      ...base, status: 'completed', lessonLog: log, lessonLogVersion: 1,
      correctionOfBookingId: id, correctionReason: memo.slice(0, 500),
      correctedAt: now, confirmSource: 'admin_correction', confirmedAt: now,
      autoConfirmed: false,
      operationHistory: [{ action: 'admin_correction_created', by: admin, at: now, sourceBookingId: id, reason: memo.slice(0, 500) }],
      isDemo: false, dataOrigin: 'real', createdAt: now, updatedAt: now
    }});
    await tx.collection('lesson_log_versions').add({ data: {
      bookingId: replacement._id, version: 1, lessonLog: log,
      submittedAt: now, submittedBy: admin, correction: true,
      isDemo: false, dataOrigin: 'real', createdAt: now
    }});
    await ref.update({ data: {
      status: 'reversed', correctionReplacementId: replacement._id,
      reversedAt: now, reversedBy: admin, reversalReason: memo.slice(0, 500),
      operationHistory: [...(booking.operationHistory || []), {
        action: 'admin_reverse_for_correction', by: admin, at: now,
        reason: memo.slice(0, 500), replacementBookingId: replacement._id
      }],
      updatedAt: now
    }});
    return { replacementBookingId: replacement._id };
  });
}

async function recall(id, reason, admin, now) {
  return db.runTransaction(async tx => {
    const ref = tx.collection('bookings').doc(id);
    const result = await ref.get();
    const booking = result.data;
    if (!booking || (booking.status !== 'pending_parent_confirm' && booking.status !== 'pending_confirm')) {
      throw Error('仅已放行且家长未确认的回执可追回');
    }
    await assertOperationalBooking(tx, booking);
    const memo = String(reason || '').trim();
    if (!memo) throw Error('追回必须填写原因');
    const deadline = new Date(Date.parse(now) + 86400000).toISOString();
    await ref.update({ data: {
      status: 'pending_review', recalledAt: now, recallReason: memo.slice(0, 500),
      recalledBy: admin, reviewDeadlineAt: deadline, reviewedAt: '',
      reviewSource: '', releasedAt: '', parentDeadlineAt: '',
      operationHistory: [...(booking.operationHistory || []), {
        action: 'admin_recall', by: admin, at: now, reason: memo.slice(0, 500)
      }],
      updatedAt: now
    }});
    return true;
  });
}

module.exports = { submit, review, releaseExpired, complete, voidLesson, correctCompleted, recall };
