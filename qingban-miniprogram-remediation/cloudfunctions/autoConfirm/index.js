const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;
const flow = require('./lessonFlow');
const { isDeadlineExpired } = require('./deadlines');
const { filterAutoConfirmCandidates } = require('./dataIsolation');
const { isExpiredAccount, buildExpiredAccountTransition } = require('./accountExpiry');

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

async function applyExpiredAccount(user,nowIso,mode){
 return db.runTransaction(async tx=>{
  const userRef=tx.collection('users').doc(user._id);
  const currentRes=await userRef.get();const current=currentRes&&currentRes.data;
  if(!isExpiredAccount(current,Date.parse(nowIso),mode))return {applied:false};
  if(current.role==='teacher'){
   if(!current.teacherId)throw new Error('教师账号缺少教师档案关联');
   const teacherRes=await tx.collection('teachers').doc(current.teacherId).get();
   const teacher=teacherRes&&teacherRes.data;
   const modeMatch=mode==='demo'?teacher&&teacher.isDemo===true&&teacher.dataOrigin==='demo':teacher&&teacher.isDemo===false&&teacher.dataOrigin==='real';
   if(!teacher||teacher.userId!==current._id||!modeMatch)throw new Error('教师账号与教师档案归属不一致');
  }
  const relatedId=current.role==='student'?current._id:current.teacherId;
  const where=current.role==='student'?{studentId:relatedId}:{teacherId:relatedId};
  const [packages,bookings]=await Promise.all([getAllRows(tx.collection('packages').where(where)),getAllRows(tx.collection('bookings').where(where))]);
  const plan=buildExpiredAccountTransition({user:current,packages,bookings,at:nowIso,mode});
  await userRef.update({data:plan.userPatch});
  for(const item of plan.packageUpdates)await tx.collection('packages').doc(item.id).update({data:item.data});
  for(const item of plan.bookingUpdates)await tx.collection('bookings').doc(item.id).update({data:item.data});
  return {applied:true,frozenPackages:plan.packageUpdates.length,cancelledBookings:plan.bookingUpdates.length};
 });
}
exports.main = async () => {
  const nowIso = new Date().toISOString();
  const nowMs = Date.parse(nowIso);
  const [pendingReviewRows, pendingParentRows, pendingLegacyRows] = await Promise.all([
    getAllRows(db.collection('bookings').where({ status: 'pending_review' })),
    getAllRows(db.collection('bookings').where({ status: 'pending_parent_confirm' })),
    getAllRows(db.collection('bookings').where({ status: 'pending_confirm' }))
  ]);

  // Older records may predate explicit deadline fields. Use submittedAt + 24h/48h
  // only when the explicit deadline is absent; malformed explicit deadlines fail closed.
  const reviewRows = pendingReviewRows.filter(row =>
    isDeadlineExpired(row, 'reviewDeadlineAt', 86400000, nowMs)
  );
  const parentRows = pendingParentRows.filter(row =>
    isDeadlineExpired(row, 'parentDeadlineAt', 172800000, nowMs)
  );
  const legacyRows = pendingLegacyRows.filter(row =>
    isDeadlineExpired(row, 'parentDeadlineAt', 172800000, nowMs)
  );

  const [users, teachers, packages] = await Promise.all([
    getAllRows(db.collection('users')),
    getAllRows(db.collection('teachers')),
    getAllRows(db.collection('packages'))
  ]);
  const relatedData = { users, teachers, packages };
  const expiredAccountsByMode={
    real:users.filter(user=>isExpiredAccount(user,nowMs,'real')),
    demo:users.filter(user=>isExpiredAccount(user,nowMs,'demo'))
  };
  const expiredAccounts=expiredAccountsByMode.real.length+expiredAccountsByMode.demo.length;
  let expiredAccountsDisabled=0,expiredAccountFailures=0,expiredPackagesFrozen=0,expiredBookingsCancelled=0;
  for(const mode of ['real','demo']){
    for(const user of expiredAccountsByMode[mode]){
      try{
        const result=await applyExpiredAccount(user,nowIso,mode);
        if(result.applied){expiredAccountsDisabled+=1;expiredPackagesFrozen+=result.frozenPackages;expiredBookingsCancelled+=result.cancelledBookings;}
      }catch(error){expiredAccountFailures+=1;console.error('[autoConfirm] account expiry failed',user._id,mode,error);}
    }
  }
  const safeReviewRows = filterAutoConfirmCandidates(reviewRows, relatedData);
  const safeParentRows = filterAutoConfirmCandidates(parentRows, relatedData);
  const safeLegacyRows = filterAutoConfirmCandidates(legacyRows, relatedData);

  let released = 0;
  let completed = 0;
  let failed = 0;

  for (const mode of ['real', 'demo']) {
    for (const booking of safeReviewRows[mode]) {
      try {
        if (await flow.releaseExpired(booking._id, nowIso, mode)) released += 1;
      } catch (error) {
        failed += 1;
        console.error('[autoConfirm] release failed', booking._id, mode, error);
      }
    }
  }

  for (const mode of ['real', 'demo']) {
    const completionCandidates = [...safeParentRows[mode], ...safeLegacyRows[mode]];
    for (const booking of completionCandidates) {
      try {
        if (await flow.complete(booking._id, 'auto', nowIso, undefined, mode)) completed += 1;
      } catch (error) {
        failed += 1;
        console.error('[autoConfirm] completion failed', booking._id, mode, error);
      }
    }
  }

  return {
    ok: true,
    reviewScanned: pendingReviewRows.length,
    parentScanned: pendingParentRows.length,
    legacyScanned: pendingLegacyRows.length,
    expiredReviewCandidates: reviewRows.length,
    expiredParentCandidates: parentRows.length,
    expiredLegacyCandidates: legacyRows.length,
    eligibleReal: safeReviewRows.real.length + safeParentRows.real.length + safeLegacyRows.real.length,
    eligibleDemo: safeReviewRows.demo.length + safeParentRows.demo.length + safeLegacyRows.demo.length,
    skippedNonOperational: reviewRows.length + parentRows.length + legacyRows.length -
      safeReviewRows.real.length - safeReviewRows.demo.length -
      safeParentRows.real.length - safeParentRows.demo.length -
      safeLegacyRows.real.length - safeLegacyRows.demo.length,
    released,
    completed,
    failed,
    expiredAccountsScanned:expiredAccounts.length,
    expiredAccountsDisabled,
    expiredAccountFailures,
    expiredPackagesFrozen,
    expiredBookingsCancelled,
    executedAt: nowIso
  };
};
