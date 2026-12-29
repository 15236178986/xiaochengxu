const cloud = require('wx-server-sdk');
const { isRealAdminUser, isLoginAllowed, getAccountAccessState, parseValidUntil } = require('./accessPolicy');
const { buildExpiredAccountTransition } = require('./accountExpiry');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

async function getAllRows(db,collectionName,where={}){
 let query=db.collection(collectionName);
 if(Object.keys(where).length)query=query.where(where);
 const rows=[];let offset=0;
 while(true){const res=await query.skip(offset).limit(100).get();const batch=res.data||[];rows.push(...batch);if(batch.length<100)break;offset+=batch.length;}
 return rows;
}
async function applyExpiredAccountTransition(user,at){
 return db.runTransaction(async tx=>{
  const userRef=tx.collection('users').doc(user._id);
  const currentRes=await userRef.get();const current=currentRes&&currentRes.data;
  if(!current||current.isDemo!==false||current.dataOrigin!=='real'||!['student','teacher'].includes(current.role))return {applied:false};
  if(current.status==='disabled'||current.status==='deleted')return {applied:false};
  if(current.role==='teacher'){
   if(!current.teacherId)throw new Error('教师账号缺少教师档案关联，无法自动冻结');
   const teacherRes=await tx.collection('teachers').doc(current.teacherId).get();
   const teacher=teacherRes&&teacherRes.data;
   if(!teacher||teacher.userId!==current._id||teacher.isDemo!==false||teacher.dataOrigin!=='real')throw new Error('教师账号与教师档案归属不一致，无法自动冻结');
  }
  const relatedId=current.role==='student'?current._id:current.teacherId;
  const where=current.role==='student'?{studentId:relatedId}:{teacherId:relatedId};
  const [packages,bookings]=await Promise.all([getAllRows(tx,'packages',where),getAllRows(tx,'bookings',where)]);
  const plan=buildExpiredAccountTransition({user:current,packages,bookings,by:'system_expiry',at});
  await userRef.update({data:plan.userPatch});
  for(const item of plan.packageUpdates)await tx.collection('packages').doc(item.id).update({data:item.data});
  for(const item of plan.bookingUpdates)await tx.collection('bookings').doc(item.id).update({data:item.data});
  return {applied:true,frozenPackages:plan.packageUpdates.length,cancelledBookings:plan.bookingUpdates.length};
 });
}
async function getUserByOpenid(openid) {
  const res = await db.collection('users').where({ _openid: openid }).limit(1).get();
  return res.data && res.data.length > 0 ? res.data[0] : null;
}

exports.main = async (event) => {
  const { action } = event || {};
  const wxContext = cloud.getWXContext();
  const openid = wxContext.OPENID;
  const now = new Date().toISOString();

  try {
    if (action === 'login') {
      const user = await getUserByOpenid(openid);
      if (!user) {
        return { ok: true, bound: false, openid };
      }
      if (user.status === 'deleted') {
        return { ok: false, bound: false, message: '该账号已被管理员从业务列表移除，无法登录。' };
      }
      const accessState=getAccountAccessState(user,now);
      if (!accessState.allowed && ['disabled','expired','invalid_expiry'].includes(accessState.reason)) {
        if(accessState.reason==='expired'){
          try{await applyExpiredAccountTransition(user,now);}
          catch(expiryError){console.error('[auth] automatic expiry transition failed',expiryError);}
        }
        const message=accessState.reason==='expired'?'账号有效期已到，已停止登录；剩余课时及未开始预约已按规则冻结/取消，请联系管理员续期。':accessState.reason==='invalid_expiry'?'账号有效期配置异常，请联系管理员核对。':'账号已停用，请联系管理员恢复。';
        return {ok:false,bound:false,message,accountAccess:accessState.reason};
      }
      if (!isLoginAllowed(user,now)) {
        return { ok: false, bound: false, message: '示例账号不可登录真实业务，请使用真实账号或管理员预览功能。' };
      }
      let teacherInfo = null;
      if (user.role === 'teacher' && user.teacherId) {
        const tRes = await db.collection('teachers').doc(user.teacherId).get().catch(() => ({ data: null }));
        teacherInfo = tRes.data || null;
        if (teacherInfo && teacherInfo.status === 'deleted') {
          return { ok: false, bound: false, message: '该教师账号已从业务列表移除，无法登录。' };
        }
      }
      return {
        ok: true,
        bound: true,
        isRealAdmin: isRealAdminUser(user),
        user: {
          _id: user._id,
          role: user.role,
          name: user.name,
          grade: user.grade || '',
          targetSubject: user.targetSubject || '',
          trialUsedCount: Number(user.trialUsedCount || 0),
          trialQuota: Number(user.trialQuota || 0),
          compTrialQuota: Number(user.compTrialQuota || 0),
          teacherId: user.teacherId || '',
          status: user.status || 'active',
          validUntil: user.validUntil || ''
        },
        teacherInfo
      };
    }

    if (action === 'redeemInviteCode') {
      const rawCode = String(event.code || '').trim().toUpperCase();
      const inputName = String(event.name || '').trim().slice(0, 40);
      const inputGrade = String(event.grade || '').trim().slice(0, 30);
      if (!openid) throw new Error('未获取微信身份');
      if (!rawCode) throw new Error('请输入邀请码');
      return await db.runTransaction(async tx => {
        const existingRes = await tx.collection('users').where({ _openid: openid }).limit(1).get();
        if (existingRes.data && existingRes.data.length) throw new Error('账号已绑定，请联系管理员');
        const codeRes = await tx.collection('invite_codes').where({ code: rawCode }).limit(1).get();
        if (!codeRes.data || !codeRes.data.length) throw new Error('邀请码不存在');
        const codeDoc = codeRes.data[0];
        if (codeDoc.status !== 'unused') throw new Error('邀请码已失效');
        const inviteExpiry=parseValidUntil(codeDoc.validUntil);
        if(inviteExpiry===null||Number.isNaN(inviteExpiry)||inviteExpiry<=Date.now())throw new Error('邀请码已过期或有效期配置无效，请联系管理员重新发放');
        const role = codeDoc.role;
        if (!['student', 'teacher'].includes(role)) throw new Error('邀请码角色无效');
        const finalName = inputName || codeDoc.presetName || (role === 'teacher' ? '新入驻老师' : '新学员');
        const trialQuota = Number(codeDoc.presetTrialQuota ?? 1);
        const compTrialQuota = Number(codeDoc.presetCompTrialQuota ?? 0);
        if (role === 'student' && (!Number.isInteger(trialQuota) || trialQuota < 0 || trialQuota > 6 || !Number.isInteger(compTrialQuota) || compTrialQuota < 0)) throw new Error('试课权益配置无效');
        let teacherId = '';
        if (role === 'teacher') {
          const tAdd = await tx.collection('teachers').add({data:{userId:'',isDemo:false,dataOrigin:'real',name:finalName,avatarInitial:finalName.slice(0,1)||'师',themeColor:'#0F766E',schoolTag:'待完善院校信息',gradeYear:'',subjects:[],grades:[],mode:'线上腾讯会议',tagline:'请完善个人简介与可授课时间',bio:'',availableSlots:[],highlights:[],auditStatus:'pending',dispatchPaused:false,isBlacklisted:false,courtesyQuotaHours:3,courtesyUsedHours:0,updatedAt:now}});
          teacherId = tAdd._id;
          await tx.collection('teacher_internal').add({data:{teacherId,isDemo:false,dataOrigin:'real',internalGrade:'待评',internalScore:0,trialEvalNote:'',violations:[],pauseUntil:'',settlementMemo:'',updatedAt:now}});
        }
        const newUser = {_openid:openid,isDemo:false,dataOrigin:'real',role,name:finalName,grade:role==='student'?(inputGrade||codeDoc.presetGrade||''):'',targetSubject:'',trialUsedCount:0,trialQuota:role==='student'?trialQuota:0,compTrialQuota:role==='student'?compTrialQuota:0,teacherId,status:'active',inviteCodeUsed:rawCode,createdAt:now};
        if (role === 'student') { newUser.favoriteTeacherIds = []; newUser.selectedTeacherIds = []; newUser.selectedTeacherId = ''; }
        const uAdd = await tx.collection('users').add({data:newUser});
        if (teacherId) await tx.collection('teachers').doc(teacherId).update({data:{userId:uAdd._id,updatedAt:now}});
        await tx.collection('invite_codes').doc(codeDoc._id).update({data:{status:'used',usedByOpenid:openid,usedAt:now}});
        return {ok:true,message:'邀请码核销成功，已完成身份绑定',isRealAdmin:false,user:{_id:uAdd._id,...newUser,_openid:undefined}};
      });
    }

    if (action === 'resetBinding') {
      const caller = await getUserByOpenid(openid);
      if (!isRealAdminUser(caller)) {
        return { ok: false, message: '无权限：仅管理员可重置账号绑定' };
      }
      const { userId } = event;
      if (!userId) {
        return { ok: false, message: '缺少目标用户 ID' };
      }
      await db.collection('users').doc(userId).update({
        data: {
          _openid: `RESET_${Date.now()}_${userId}`,
          status: 'unbound',
          updatedAt: now
        }
      });
      return { ok: true, message: '已重置该账号绑定，用户可使用新邀请码重新绑定' };
    }

    return { ok: false, message: '未知 auth 操作' };
  } catch (err) {
    console.error('[auth] error', err);
    return { ok: false, message: err.message || '服务异常' };
  }
};
