const ACTION_LABELS={
  student_favorite_teacher:'收藏教师',
  student_unfavorite_teacher:'取消收藏教师',
  student_select_teacher:'选择教师',
  student_clear_selected_teacher:'取消选择教师',
  admin_adjust_trial_quota:'调整试课次数',
  admin_grant_comp_trial_quota:'发放补偿试课次数',
  admin_adjust_comp_trial_quota:'调整补偿试课次数',
  admin_audit_teacher:'审核教师',
  admin_record_violation:'记录教师违约',
  admin_generate_invite_code:'生成邀请码',
  admin_reset_user_binding:'重置用户绑定',
  admin_renew:'续充课时包',
  admin_assign:'创建课时包',
  admin_confirm_close:'确认课时包结单',
  admin_void_remaining_lessons:'作废剩余课时',
  admin_adjust_remaining_lessons:'调整剩余课时',
  admin_soft_delete:'软删除误创建课时包',
  admin_soft_delete_miscreated_student:'删除误创建学员',
  admin_delete_miscreated_booking:'删除误创建预约/课程',
  admin_delete_miscreated_booking_refund:'恢复误创建预约占用的权益',
  teacher_accept:'教师接受预约',
  teacher_reject:'教师拒绝预约',
  teacher_reschedule:'教师调整上课时间',
  teacher_submit:'教师提交回执',
  student_book_trial:'预约试课',
  student_book_comp_trial:'预约补偿试课',
  student_book_management_gift:'预约管理赠课',
  student_book_formal:'预约正课',
  student_cancel:'取消预约',
  student_no_show:'记录爽约',
  teacher_request_close:'教师申请课时包结单',
  grant:'发放赠课额度',
  student_submit_complaint:'学生提交投诉',
  admin_update_complaint:'管理员更新投诉处理状态'
};
const OLD_FIELDS=['before','previousValue','fromStatus','previousStatus','totalBefore','remainingBefore','pendingBefore','usedBefore','noShowBefore','voidedBefore','usedLessonsBefore'];
const NEW_FIELDS=['after','newValue','toStatus','status','auditStatus','totalAfter','remainingAfter','pendingAfter','usedAfter','noShowAfter','voidedAfter','usedLessonsAfter'];

function printable(value){
  if(value===undefined||value===null)return '';
  if(typeof value==='string')return value;
  if(typeof value==='number'||typeof value==='boolean')return String(value);
  try{return JSON.stringify(value);}catch(_){return String(value);}
}
function pickContent(entry,fields){
  const picked={};
  for(const key of fields)if(Object.prototype.hasOwnProperty.call(entry,key))picked[key]=entry[key];
  const keys=Object.keys(picked);
  if(!keys.length)return '未记录';
  if(keys.length===1)return printable(picked[keys[0]]);
  return JSON.stringify(picked);
}
function operationContent(entry={}){
  const oldFields=Array.from(new Set([...OLD_FIELDS,...Object.keys(entry).filter(key=>key.endsWith('Before'))]));
  const newFields=Array.from(new Set([...NEW_FIELDS,...Object.keys(entry).filter(key=>key.endsWith('After'))]));
  return {oldContent:pickContent(entry,oldFields),newContent:pickContent(entry,newFields)};
}
function entryMatchesMode(entry,mode){
  if(entry&&entry.dataMode&&entry.dataMode!==mode)return false;
  if(entry&&typeof entry.isDemo==='boolean'&&entry.isDemo!==(mode==='demo'))return false;
  if(entry&&entry.dataOrigin&&entry.dataOrigin!==mode)return false;
  return true;
}
function actorIndex(users,teachers,admin){
  const byId=new Map(),byOpenid=new Map(),teacherById=new Map();
  for(const user of users){
    const role=user.role==='student'?'学员':user.role==='teacher'?'教师':'管理员';
    const actor={id:user._id,name:user.name||user._id,role};
    if(user._id)byId.set(user._id,actor);
    if(user._openid)byOpenid.set(user._openid,actor);
  }
  for(const teacher of teachers)if(teacher._id)teacherById.set(teacher._id,{id:teacher._id,name:teacher.name||teacher._id,role:'教师'});
  if(admin){
    const actor={id:admin._id||admin.openid||'',name:admin.name||'管理员',role:'管理员'};
    if(admin._id)byId.set(admin._id,actor);
    if(admin.openid)byOpenid.set(admin.openid,actor);
  }
  return {byId,byOpenid,teacherById};
}
function inferRole(action){
  const value=String(action||'');
  if(value.startsWith('admin_'))return '管理员';
  if(value.startsWith('teacher_'))return '教师';
  if(value.startsWith('student_'))return '学员';
  if(value.startsWith('system_')||value.startsWith('auto_'))return '系统';
  return '未识别';
}
function resolveActor(entry,actors){
  const by=String(entry.by||'');
  const actor=actors.byId.get(by)||actors.byOpenid.get(by)||actors.teacherById.get(by);
  if(actor)return {operatorId:by,operatorName:actor.name,operatorRole:actor.role};
  const role=inferRole(entry.action);
  return {operatorId:by,operatorName:by||'未记录',operatorRole:role};
}
function objectMeta(collection,row){
  if(collection==='users')return {objectType:row.role==='student'?'学员':row.role==='teacher'?'教师账号':'用户账号',objectName:row.name||row._id};
  if(collection==='teachers')return {objectType:'教师',objectName:row.name||row._id};
  if(collection==='packages')return {objectType:'课时包',objectName:row.subject||row._id};
  if(collection==='bookings')return {objectType:'预约/课程',objectName:[row.studentName,row.teacherName,row.subject].filter(Boolean).join(' / ')||row._id};
  if(collection==='codes')return {objectType:'邀请码',objectName:row.code||row._id};
  if(collection==='internals')return {objectType:'教师内部档案',objectName:row.teacherId||row._id};
  if(collection==='complaints')return {objectType:'投诉记录',objectName:[row.studentName,row.teacherName,row.problemType].filter(Boolean).join(' / ')||row._id};
  return {objectType:collection,objectName:row.name||row._id};
}
function buildOperationLog({users=[],teachers=[],packages=[],bookings=[],codes=[],internals=[],complaints=[],admin=null,mode='real'}={}){
  if(mode!=='real'&&mode!=='demo')throw new Error('invalid data mode: expected real or demo');
  const actors=actorIndex(users,teachers,admin);
  const rows=[];
  const sourceDefs=[
    {collection:'users',rows:users,fields:['operationHistory','trialQuotaHistory','compTrialQuotaHistory','managementGiftHistory']},
    {collection:'teachers',rows:teachers,fields:['operationHistory','teacherGiftHistory']},
    {collection:'packages',rows:packages,fields:['operationHistory']},
    {collection:'bookings',rows:bookings,fields:['operationHistory']},
    {collection:'codes',rows:codes,fields:['operationHistory']},
    {collection:'internals',rows:internals,fields:['operationHistory']},
    {collection:'complaints',rows:complaints,fields:['operationHistory']}
  ];
  for(const source of sourceDefs){
    for(const parent of source.rows||[]){
      if(!parent||!parent._id)continue;
      const meta=objectMeta(source.collection,parent);
      for(const field of source.fields){
        const history=Array.isArray(parent[field])?parent[field]:[];
        history.forEach((entry,index)=>{
          if(!entry||typeof entry!=='object'||!entryMatchesMode(entry,mode))return;
          const action=String(entry.action||entry.type||field);
          const actor=resolveActor(entry,actors);
          const change=operationContent(entry);
          rows.push({
            id:[source.collection,parent._id,field,index].join(':'),
            objectType:meta.objectType,
            objectId:parent._id,
            objectName:meta.objectName,
            operatorId:actor.operatorId,
            operatorName:actor.operatorName,
            operatorRole:actor.operatorRole,
            operatedAt:entry.at||entry.createdAt||'',
            operationType:ACTION_LABELS[action]||action,
            actionCode:action,
            oldContent:change.oldContent,
            newContent:change.newContent,
            sourceField:field
          });
        });
      }
    }
  }
  return rows.sort((a,b)=>{
    const ta=Date.parse(a.operatedAt)||0,tb=Date.parse(b.operatedAt)||0;
    return tb-ta||String(b.id).localeCompare(String(a.id));
  });
}
module.exports={buildOperationLog,operationContent,entryMatchesMode};
