function appendHistory(teacher, entry) {
  return [...(Array.isArray(teacher.operationHistory) ? teacher.operationHistory : []), entry];
}

function buildTeacherLifecycleUpdate(teacher, action, by, at, mode) {
  if (!teacher) throw new Error('教师不存在');
  if (mode !== 'real' && mode !== 'demo') throw new Error('invalid data mode: expected real or demo');
  const currentStatus = teacher.status || 'active';
  const base = { by, at, statusBefore:currentStatus, dataMode:mode };
  if (action === 'down') {
    if (currentStatus === 'deleted' || currentStatus === 'voided') throw new Error('已删除或已终止合作的教师不能下架');
    if (teacher.auditStatus !== 'approved' || teacher.isBlacklisted || teacher.dispatchPaused) {
      throw new Error('仅已通过且当前未暂停派单的教师可以下架');
    }
    return {
      status:'off',
      cooperationStatus:'active',
      isListed:false,
      dispatchPaused:true,
      offAt:at,
      offBy:by,
      operationHistory:appendHistory(teacher,{...base,action:'admin_teacher_down',statusAfter:'off',cooperationStatus:'active',isListedBefore:teacher.isListed!==false,isListedAfter:false,dispatchPausedBefore:Boolean(teacher.dispatchPaused),dispatchPausedAfter:true}),
      updatedAt:at
    };
  }
  if (action === 'void') {
    if (currentStatus === 'deleted' || currentStatus === 'voided') throw new Error('教师已删除或已终止合作');
    return {
      status:'voided',
      cooperationStatus:'terminated',
      isListed:false,
      dispatchPaused:true,
      voidedAt:at,
      voidedBy:by,
      operationHistory:appendHistory(teacher,{...base,action:'admin_terminate_teacher',statusAfter:'voided',cooperationStatus:'terminated',isListedBefore:teacher.isListed!==false,isListedAfter:false,dispatchPausedBefore:Boolean(teacher.dispatchPaused),dispatchPausedAfter:true}),
      updatedAt:at
    };
  }
  if (action === 'restore') {
    if (teacher.cooperationStatus === 'terminated') throw new Error('已终止合作的教师不能重新上架');
    if (currentStatus !== 'off' || teacher.isBlacklisted || teacher.auditStatus !== 'approved') {
      throw new Error('当前教师状态不符合条件，不能重新上架');
    }
    return {
      status:'active',
      cooperationStatus:'active',
      isListed:true,
      dispatchPaused:false,
      restoredAt:at,
      restoredBy:by,
      operationHistory:appendHistory(teacher,{...base,action:'admin_teacher_restore',statusAfter:'active',cooperationStatus:'active',isListedBefore:false,isListedAfter:true,dispatchPausedBefore:Boolean(teacher.dispatchPaused),dispatchPausedAfter:false}),
      updatedAt:at
    };
  }
  if (action === 'delete') {
    if (currentStatus === 'deleted') throw new Error('教师已经删除');
    return {
      status:'deleted',
      cooperationStatus:'deleted',
      isListed:false,
      dispatchPaused:true,
      deletedAt:at,
      deletedBy:by,
      operationHistory:appendHistory(teacher,{...base,action:'admin_soft_delete_teacher',statusAfter:'deleted',cooperationStatus:'deleted',isListedBefore:teacher.isListed!==false,isListedAfter:false,dispatchPausedBefore:Boolean(teacher.dispatchPaused),dispatchPausedAfter:true}),
      updatedAt:at
    };
  }
  throw new Error('不支持的教师管理操作');
}

module.exports = { buildTeacherLifecycleUpdate };
