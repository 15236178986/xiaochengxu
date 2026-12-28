const test=require('node:test');
const assert=require('node:assert/strict');
const Module=require('node:module');

function makeHarness(){
  const state={
    users:[
      {_id:'admin-real',_openid:'admin-openid',role:'admin',isDemo:false,dataOrigin:'real'},
      {_id:'student-demo',role:'student',isDemo:true,dataOrigin:'demo',trialQuota:1,trialUsedCount:0,managementGiftQuota:0},
      {_id:'student-real',role:'student',isDemo:false,dataOrigin:'real',trialQuota:1,trialUsedCount:0,managementGiftQuota:0},
      {_id:'teacher-user-demo',role:'teacher',teacherId:'teacher-demo',isDemo:true,dataOrigin:'demo'},
      {_id:'teacher-user-real',role:'teacher',teacherId:'teacher-real',isDemo:false,dataOrigin:'real'}
    ],
    teachers:[
      {_id:'teacher-demo',userId:'teacher-user-demo',isDemo:true,dataOrigin:'demo',auditStatus:'pending',teacherGiftQuota:0,operationHistory:[]},
      {_id:'teacher-real',userId:'teacher-user-real',isDemo:false,dataOrigin:'real',auditStatus:'pending',teacherGiftQuota:0,operationHistory:[]}
    ],
    teacher_internal:[
      {_id:'internal-demo',teacherId:'teacher-demo',isDemo:true,dataOrigin:'demo',violations:[]},
      {_id:'internal-real',teacherId:'teacher-real',isDemo:false,dataOrigin:'real',violations:[]}
    ]
  };
  const collection=name=>({
    criteria:null,
    where(criteria){this.criteria=criteria;return this;},
    limit(){return this;},
    async get(){
      const rows=state[name]||[];
      return {data:rows.filter(row=>!this.criteria||Object.entries(this.criteria).every(([key,value])=>row[key]===value))};
    },
    doc(id){
      return {
        async get(){return {data:(state[name]||[]).find(row=>row._id===id)||null};},
        async update({data}){
          const row=(state[name]||[]).find(item=>item._id===id);
          if(!row)throw new Error('missing '+name+'/'+id);
          Object.assign(row,data);
        }
      };
    }
  });
  const db={command:{},collection,async runTransaction(callback){return callback({collection});}};
  const cloud={DYNAMIC_CURRENT_ENV:'test',init(){},database(){return db;},getWXContext(){return{OPENID:'admin-openid'};}};
  return{state,cloud};
}
async function loadAdmin(cloud){
  const original=Module._load;
  Module._load=function(request,parent,isMain){if(request==='wx-server-sdk')return cloud;return original.call(this,request,parent,isMain);};
  try{const file=require.resolve('../cloudfunctions/admin/index');delete require.cache[file];return require(file);}
  finally{Module._load=original;}
}

test('demo mode permits teacher audit, violation and quota operations on demo records only',async()=>{
  const {state,cloud}=makeHarness();
  const admin=await loadAdmin(cloud);
  const audit=await admin.main({action:'auditTeacher',dataMode:'demo',teacherId:'teacher-demo',auditStatus:'approved',internalGrade:'A',internalScore:90});
  const violation=await admin.main({action:'recordViolation',dataMode:'demo',teacherId:'teacher-demo',violationType:'trial_no_show',memo:'demo violation'});
  const studentQuota=await admin.main({action:'adjustStudentQuota',dataMode:'demo',studentId:'student-demo',trialQuotaDelta:1});
  const teacherQuota=await admin.main({action:'adjustTeacherGiftQuota',dataMode:'demo',teacherId:'teacher-demo',delta:3,requestId:'demo_grant_0001'});
  const managementQuota=await admin.main({action:'adjustManagementGiftQuota',dataMode:'demo',studentId:'student-demo',delta:2});
  assert.equal(audit.ok,true,audit.message);
  assert.equal(violation.ok,true,violation.message);
  assert.equal(studentQuota.ok,true,studentQuota.message);
  assert.equal(teacherQuota.ok,true,teacherQuota.message);
  assert.equal(managementQuota.ok,true,managementQuota.message);
  assert.equal(state.teachers[0].auditStatus,'approved');
  assert.equal(state.teachers[0].teacherGiftQuota,3);
  assert.equal(state.teachers[0].dispatchPaused,true);
  assert.equal(state.teacher_internal[0].violations.length,1);
  assert.equal(state.users[1].trialQuota,2);
  assert.equal(state.users[1].managementGiftQuota,2);
  assert.equal(state.teachers[1].auditStatus,'pending');
  assert.equal(state.teachers[1].teacherGiftQuota,0);
  assert.equal(state.users[2].trialQuota,1);
  assert.equal(state.users[2].managementGiftQuota,0);
});

test('demo-mode quota and teacher actions reject real records without changing them',async()=>{
  const {state,cloud}=makeHarness();
  const admin=await loadAdmin(cloud);
  const quota=await admin.main({action:'adjustStudentQuota',dataMode:'demo',studentId:'student-real',trialQuotaDelta:1});
  const audit=await admin.main({action:'auditTeacher',dataMode:'demo',teacherId:'teacher-real',auditStatus:'approved'});
  const gift=await admin.main({action:'adjustTeacherGiftQuota',dataMode:'demo',teacherId:'teacher-real',delta:3,requestId:'demo_grant_0002'});
  assert.equal(quota.ok,false);
  assert.equal(audit.ok,false);
  assert.equal(gift.ok,false);
  assert.equal(state.users[2].trialQuota,1);
  assert.equal(state.teachers[1].auditStatus,'pending');
  assert.equal(state.teachers[1].teacherGiftQuota,0);
});

test('real-account binding and global config actions remain explicitly blocked in demo mode',async()=>{
  const {state,cloud}=makeHarness();
  const admin=await loadAdmin(cloud);
  for(const action of ['generateInviteCode','resetUserBinding','updateConfig']){
    const result=await admin.main({action,dataMode:'demo',userId:'student-demo'});
    assert.equal(result.ok,false,action);
    assert.match(result.message,/真实账号绑定或全局系统配置/);
  }
  assert.equal(state.users[1].role,'student');
});
