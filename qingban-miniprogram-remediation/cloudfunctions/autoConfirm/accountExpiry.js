function belongsToMode(row,mode){
 if(!row)return false;
 if(mode==='demo')return row.isDemo===true&&row.dataOrigin==='demo';
 if(mode==='real')return row.isDemo===false&&row.dataOrigin==='real';
 return false;
}
function parseExpiry(value){
 if(value===undefined||value===null||value==='')return null;
 const raw=String(value).trim();const dateOnly=/^\d{4}-\d{2}-\d{2}$/.test(raw);
 const ts=Date.parse(dateOnly?raw+'T23:59:59.999+08:00':raw);
 return Number.isFinite(ts)?ts:NaN;
}
function isExpiredAccount(user,nowMs,mode){
 const actualMode=mode||(belongsToMode(user,'real')?'real':belongsToMode(user,'demo')?'demo':'');
 if(!user||!['student','teacher'].includes(user.role)||!belongsToMode(user,actualMode)||user.status==='disabled'||user.status==='deleted')return false;
 const expiry=parseExpiry(user.validUntil);
 return Number.isFinite(expiry)&&expiry<=nowMs;
}
function buildExpiredAccountTransition({user,packages=[],bookings=[],by='system_expiry',at,mode}){
 const actualMode=mode||(belongsToMode(user,'real')?'real':belongsToMode(user,'demo')?'demo':'');
 if(!user||!['student','teacher'].includes(user.role)||!belongsToMode(user,actualMode))throw new Error('账号身份或数据模式无效');
 const packageUpdates=packages.filter(row=>belongsToMode(row,actualMode)&&Number(row.remainingLessons||0)>0&&row.frozenByAccountAccess!==true).map(row=>({
  id:row._id,data:{accountFrozen:true,frozenByAccountAccess:true,frozenRemainingLessons:Number(row.remainingLessons||0),accountFrozenAt:at,accountFrozenBy:by,
   operationHistory:[...(Array.isArray(row.operationHistory)?row.operationHistory:[]),{action:'account_expiry_freeze',by,at,dataMode:actualMode,remainingLessons:Number(row.remainingLessons||0)}],updatedAt:at}
 }));
 const active=new Set(['pending_teacher','confirmed']);
 const bookingUpdates=bookings.filter(row=>belongsToMode(row,actualMode)&&active.has(row.status)&&Number.isFinite(Date.parse(row.scheduledAt||''))&&Date.parse(row.scheduledAt)>Date.parse(at)).map(row=>({
  id:row._id,data:{status:'cancelled',cancelledAt:at,cancelledBy:by,cancelReason:'账号有效期已到，未开始的预约自动取消',accountAccessCancelled:true,
   operationHistory:[...(Array.isArray(row.operationHistory)?row.operationHistory:[]),{action:'account_expiry_cancel_future_booking',by,at,dataMode:actualMode,fromStatus:row.status,toStatus:'cancelled'}],updatedAt:at}
 }));
 return {userPatch:{status:'disabled',disabledAt:at,disabledBy:by,expiredAt:at,accountAccessHistory:[...(Array.isArray(user.accountAccessHistory)?user.accountAccessHistory:[]),{action:'expire_auto_disable',by,at,dataMode:actualMode,frozenPackageCount:packageUpdates.length,cancelledBookingCount:bookingUpdates.length}],updatedAt:at},packageUpdates,bookingUpdates};
}
module.exports={parseExpiry,isExpiredAccount,buildExpiredAccountTransition};
