const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

function loadStudentHandler(db, openid, getTempFileURL = async () => ({fileList:[]})) {
  const originalLoad = Module._load;
  const cloud = {
    DYNAMIC_CURRENT_ENV: 'test-env',
    init() {},
    database() { return db; },
    getWXContext() { return { OPENID: openid }; },
    getTempFileURL
  };
  Module._load = function(request, parent, isMain) {
    if (request === 'wx-server-sdk') return cloud;
    return originalLoad.call(this, request, parent, isMain);
  };
  try {
    const modulePath = require.resolve('../cloudfunctions/student/index');
    delete require.cache[modulePath];
    return require(modulePath);
  } finally {
    Module._load = originalLoad;
  }
}

function createDb() {
  const student = {
    _id: 'student-1',
    _openid: 'student-openid',
    role: 'student',
    trialUsedCount: 1,
    trialQuota: 2,
    managementGiftQuota: 1,
    isDemo: false,
    dataOrigin: 'real'
  };
  const teacherUser = {
    _id: 'teacher-user-1',
    role: 'teacher',
    teacherId: 'teacher-1',
    isDemo: false,
    dataOrigin: 'real'
  };
  const teacher = {
    _id: 'teacher-1',
    userId: 'teacher-user-1',
    name: '教师甲',
    auditStatus: 'approved',
    isDemo: false,
    dataOrigin: 'real',
    isBlacklisted: false,
    dispatchPaused: false,
    subjects: ['数学'],
    photoUrl: 'cloud://env/main.jpg',
    portfolioImages: [{ id: 'img-1', url: 'cloud://env/main.jpg', sortOrder: 0 }],
    portfolioVideos: [
      { id: 'video-1', url: 'cloud://env/video-1.mp4', title: '第一课', sortOrder: 0 },
      { id: 'video-2', url: 'https://cdn.example/video-2.mp4', title: '第二课', sortOrder: 1 }
    ],
    internalGrade: 'S',
    internalScore: 100,
    teacherGiftQuota: 88,
    violations: [{ type: 'private' }]
  };
  const users = [student, teacherUser];
  const teachers = [teacher];
  const packages = [{ _id: 'pkg-1', studentId: student._id, teacherId: teacher._id, status: 'active', isDemo: false, dataOrigin: 'real' }];
  const bookings = [{ _id:'booking-replay',studentId:student._id,teacherId:teacher._id,packageId:'pkg-1',status:'completed',isDemo:false,dataOrigin:'real',lessonCompletedAt:new Date(Date.now()-86400000).toISOString(),submittedAt:new Date(Date.now()-86400000).toISOString(),lessonLog:{replayLink:'cloud://env/replay.mp4',replayCode:'1234'} }];

  function makeQuery(rows) {
    let criteria = null;
    let offset = 0;
    let pageSize = 100;
    return {
      where(value) { criteria = value; return this; },
      skip(value) { offset = value; return this; },
      limit(value) { pageSize = value; return this; },
      async get() {
        const filtered = criteria
          ? rows.filter(row => Object.entries(criteria).every(([key, value]) => row[key] === value))
          : rows;
        return { data: filtered.slice(offset, offset + pageSize) };
      }
    };
  }

  const db = {
    command: {},
    collection(name) {
      if (name === 'users') {
        const query=makeQuery(users);
        return Object.assign(query,{doc(id) { return { async get() { return { data: users.find(user => user._id === id) || null }; } }; }});
      }
      if (name === 'teachers') {
        const query=makeQuery(teachers);
        return Object.assign(query,{doc(id) { return { async get() { return { data: id === teacher._id ? teacher : null }; } }; }});
      }
      if (name === 'packages') {
        return makeQuery(packages);
      }
      if (name === 'bookings') {
        const query=makeQuery(bookings);
        return Object.assign(query,{doc(id){return{async get(){return{data:bookings.find(row=>row._id===id)||null};}};}});
      }
      throw new Error('unexpected collection: ' + name);
    }
  };
  return { db, teacher, student, bookings, packages };
}

test('student getTeacherDetail returns the public multi-video portfolio and strips internal teacher fields', async () => {
  const fixture = createDb();
  const handler = loadStudentHandler(fixture.db, 'student-openid');
  const result = await handler.main({ action: 'getTeacherDetail', teacherId: 'teacher-1' });

  assert.equal(result.ok, true, result.message);
  assert.equal(result.canBook,true);
  assert.deepEqual(result.teacher.portfolioVideos.map(video => video.id), ['video-1', 'video-2']);
  assert.equal(result.teacher.portfolioImages.length, 1);
  assert.equal(result.activePackages.length, 1);
  assert.equal(result.quota.trialQuota, 2);
  assert.equal('internalGrade' in result.teacher, false);
  assert.equal('internalScore' in result.teacher, false);
  assert.equal('teacherGiftQuota' in result.teacher, false);
  assert.equal('violations' in result.teacher, false);
});

test('student can fetch a private replay URL only while the seven-day window remains open',async()=>{
  const fixture=createDb();
  let request;
  const handler=loadStudentHandler(fixture.db,'student-openid',async args=>{
    request=args;
    return {fileList:[{fileID:'cloud://env/replay.mp4',tempFileURL:'https://temporary.example/replay?sig=one'}]};
  });
  const result=await handler.main({action:'getReplayAccess',bookingId:'booking-replay'});
  assert.equal(result.ok,true,result.message);
  assert.equal(result.accessType,'cloud');
  assert.match(result.url,/^https:\/\/temporary\.example/);
  assert.ok(request.fileList[0].maxAge>0&&request.fileList[0].maxAge<=86400);
  assert.equal(result.tempUrlMaxAge,request.fileList[0].maxAge);
});

test('student replay access rejects expired and unknown completion times before requesting a file URL',async()=>{
  const fixture=createDb();
  fixture.bookings[0].lessonCompletedAt=new Date(Date.now()-8*86400000).toISOString();
  fixture.bookings[0].submittedAt=new Date(Date.now()-8*86400000).toISOString();
  let calls=0;
  const handler=loadStudentHandler(fixture.db,'student-openid',async()=>{calls++;return{fileList:[]};});
  const expired=await handler.main({action:'getReplayAccess',bookingId:'booking-replay'});
  assert.equal(expired.ok,false);
  assert.match(expired.message,/7天/);
  fixture.bookings[0].lessonCompletedAt='';
  fixture.bookings[0].submittedAt='';
  fixture.bookings[0].completedAt='';
  const unknown=await handler.main({action:'getReplayAccess',bookingId:'booking-replay'});
  assert.equal(unknown.ok,false);
  assert.match(unknown.message,/完成时间/);
  assert.equal(calls,0);
});

test('student replay access rejects a replay booking linked to a different data mode',async()=>{
  const fixture=createDb();
  fixture.bookings[0].isDemo=true;
  fixture.bookings[0].dataOrigin='demo';
  let calls=0;
  const handler=loadStudentHandler(fixture.db,'student-openid',async()=>{calls++;return{fileList:[]};});
  const result=await handler.main({action:'getReplayAccess',bookingId:'booking-replay'});
  assert.equal(result.ok,false);
  assert.match(result.message,/当前数据模式/);
  assert.equal(calls,0);
});

test('external replay links are returned only inside the valid window with an explicit third-party warning',async()=>{
  const fixture=createDb();
  fixture.bookings[0].lessonLog.replayLink='https://video.example/replay';
  const handler=loadStudentHandler(fixture.db,'student-openid');
  const result=await handler.main({action:'getReplayAccess',bookingId:'booking-replay'});
  assert.equal(result.ok,true,result.message);
  assert.equal(result.accessType,'external');
  assert.match(result.warning,/第三方平台/);
});

test('student can view a saved downlisted teacher but cannot book or newly select them',async()=>{
  const fixture=createDb();
  fixture.teacher.status='off';
  fixture.teacher.isListed=false;
  fixture.student.favoriteTeacherIds=['teacher-1'];
  const handler=loadStudentHandler(fixture.db,'student-openid');
  const result=await handler.main({action:'getTeacherDetail',teacherId:'teacher-1'});
  assert.equal(result.ok,true,result.message);
  assert.equal(result.canBook,false);
  assert.equal(result.isFavorite,true);
});

test('student cannot use teacher detail endpoint to enumerate an unavailable unassociated teacher',async()=>{
  const fixture=createDb();
  fixture.teacher.status='voided';
  fixture.teacher.isListed=false;
  fixture.packages.splice(0);
  const handler=loadStudentHandler(fixture.db,'student-openid');
  const result=await handler.main({action:'getTeacherDetail',teacherId:'teacher-1'});
  assert.equal(result.ok,false);
  assert.match(result.message,/没有已收藏、已选择或课时包关联/);
});
