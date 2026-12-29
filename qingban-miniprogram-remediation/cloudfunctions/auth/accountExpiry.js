function isReal(row){return Boolean(row&&row.isDemo===false&&row.dataOrigin==='real');}
function buildExpiredAccountTransition({user,packages=[],bookings=[],by='system',at}){
 if(!user||!['student','teacher'].includes(user.role)||!isReal(user))throw new Error('仅真实学员或教师账号支持自动到期停用');
 const packageUpdates=packages.filter(row=>isReal(row)&&Number(row.remainingLessons||0)>0&&row.frozenByAccountAccess!==true).map(row=>({
  id:row._id,data:{accountFrozen:true,frozenByAccountAccess:true,frozenRemainingLessons:Number(row.remainingLessons||0),accountFrozenAt:at,accountFrozenBy:by,
   operationHistory:[...(Array.isArray(row.operationHistory)?row.operationHistory:[]),{action:'account_expiry_freeze',by,at,dataMode:'real',remainingLessons:Number(row.remainingLessons||0)}],updatedAt:at}
 }));
 const active=new Set(['pending_teacher','confirmed']);
 const bookingUpdates=bookings.filter(row=>isReal(row)&&active.has(row.status)&&Number.isFinite(Date.parse(row.scheduledAt||''))&&Date.parse(row.scheduledAt)>Date.parse(at)).map(row=>({
  id:row._id,data:{status:'cancelled',cancelledAt:at,cancelledBy:by,cancelReason:'账号有效期已到，未开始的预约自动取消',accountAccessCancelled:true,
   operationHistory:[...(Array.isArray(row.operationHistory)?row.operationHistory:[]),{action:'account_expiry_cancel_future_booking',by,at,dataMode:'real',fromStatus:row.status,toStatus:'cancelled'}],updatedAt:at}
 }));
 return {userPatch:{status:'disabled',disabledAt:at,disabledBy:by,expiredAt:at,accountAccessHistory:[...(Array.isArray(user.accountAccessHistory)?user.accountAccessHistory:[]),{action:'expire_auto_disable',by,at,dataMode:'real',frozenPackageCount:packageUpdates.length,cancelledBookingCount:bookingUpdates.length}],updatedAt:at},packageUpdates,bookingUpdates};
}
module.exports={buildExpiredAccountTransition};
