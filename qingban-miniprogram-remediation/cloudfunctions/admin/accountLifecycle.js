function validModeRecord(row,mode){
  if(!row)return false;
  if(mode==='demo')return row.isDemo===true&&row.dataOrigin==='demo';
  return row.isDemo===false&&row.dataOrigin==='real';
}
function buildAccountAccessTransition({user,packages=[],bookings=[],action,validUntil='',by,at,mode='real'}){
  if(!user||!['student','teacher'].includes(user.role))throw new Error('仅学员或教师账号支持此操作');
  if(!validModeRecord(user,mode))throw new Error('目标账号不属于当前数据模式');
  if(user.status==='deleted')throw new Error('已删除账号不能停用或续期');
  if(!['disable','renew'].includes(action))throw new Error('不支持的账号操作');
  if(action==='disable'&&user.status==='disabled')throw new Error('账号已经停用');
  if(action==='renew'){
    const ts=Date.parse(String(validUntil||''));
    if(!Number.isFinite(ts)||ts<=Date.parse(at))throw new Error('续期日期必须是有效的未来时间');
    const packageUpdates=packages.filter(row=>validModeRecord(row,mode)&&row.frozenByAccountAccess===true).map(row=>({
      id:row._id,data:{accountFrozen:false,frozenByAccountAccess:false,accountUnfrozenAt:at,accountUnfrozenBy:by,
        operationHistory:[...(Array.isArray(row.operationHistory)?row.operationHistory:[]),{action:'account_access_restore',by,at,dataMode:mode,remainingLessons:Number(row.remainingLessons||0)}],updatedAt:at}
    }));
    return {userPatch:{status:'active',validUntil,accountRenewedAt:at,accountRenewedBy:by,accountAccessHistory:[...(Array.isArray(user.accountAccessHistory)?user.accountAccessHistory:[]),{action:'renew',by,at,validUntil,dataMode:mode}],updatedAt:at},packageUpdates,bookingUpdates:[]};
  }
  const packageUpdates=packages.filter(row=>validModeRecord(row,mode)&&Number(row.remainingLessons||0)>0&&row.frozenByAccountAccess!==true).map(row=>({
    id:row._id,data:{accountFrozen:true,frozenByAccountAccess:true,frozenRemainingLessons:Number(row.remainingLessons||0),accountFrozenAt:at,accountFrozenBy:by,
      operationHistory:[...(Array.isArray(row.operationHistory)?row.operationHistory:[]),{action:'account_access_freeze',by,at,dataMode:mode,remainingLessons:Number(row.remainingLessons||0)}],updatedAt:at}
  }));
  const futureStatuses=new Set(['pending_teacher','confirmed']);
  const bookingUpdates=bookings.filter(row=>validModeRecord(row,mode)&&futureStatuses.has(row.status)&&Number.isFinite(Date.parse(row.scheduledAt||''))&&Date.parse(row.scheduledAt)>Date.parse(at)).map(row=>({
    id:row._id,data:{status:'cancelled',cancelledAt:at,cancelledBy:by,cancelReason:'账号停用，未开始的预约自动取消',accountAccessCancelled:true,
      operationHistory:[...(Array.isArray(row.operationHistory)?row.operationHistory:[]),{action:'account_access_cancel_future_booking',by,at,dataMode:mode,fromStatus:row.status,toStatus:'cancelled'}],updatedAt:at}
  }));
  return {userPatch:{status:'disabled',disabledAt:at,disabledBy:by,accountAccessHistory:[...(Array.isArray(user.accountAccessHistory)?user.accountAccessHistory:[]),{action:'disable',by,at,dataMode:mode,frozenPackageCount:packageUpdates.length,cancelledBookingCount:bookingUpdates.length}],updatedAt:at},packageUpdates,bookingUpdates};
}
module.exports={buildAccountAccessTransition};
