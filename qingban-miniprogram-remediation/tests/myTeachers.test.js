const test=require('node:test');
const assert=require('node:assert/strict');
const {buildMyTeachers,addSelectedTeacherId,removeSelectedTeacherId,toggleFavoriteTeacherId}=require('../cloudfunctions/student/myTeachers');
const real={isDemo:false,dataOrigin:'real'};
const demo={isDemo:true,dataOrigin:'demo'};

test('my teachers combines selected, favorite and package teachers while keeping teacher capabilities visible',()=>{
  const student={_id:'s1',role:'student',favoriteTeacherIds:['t1'],selectedTeacherIds:['t2','t4'],selectedTeacherId:'t2',...real};
  const teachers=[
    {_id:'t1',userId:'u1',name:'可预约老师',auditStatus:'approved',status:'active',isListed:true,isBlacklisted:false,dispatchPaused:false,subjects:['数学'],availableSlots:['周一 18:00'],portfolioVideos:[{url:'https://example.com/a.mp4'}],...real},
    {_id:'t2',userId:'u2',name:'已下架老师',auditStatus:'approved',status:'off',isListed:false,isBlacklisted:false,dispatchPaused:false,subjects:['英语'],...real},
    {_id:'t3',userId:'u3',name:'示例老师',auditStatus:'approved',status:'active',isListed:true,isBlacklisted:false,dispatchPaused:false,...demo},
    {_id:'t4',userId:'u4',name:'第二位已选老师',auditStatus:'approved',status:'active',isListed:true,isBlacklisted:false,dispatchPaused:false,...real}
  ];
  const users=[
    {_id:'u1',role:'teacher',teacherId:'t1',...real},
    {_id:'u2',role:'teacher',teacherId:'t2',...real},
    {_id:'u3',role:'teacher',teacherId:'t3',...demo},
    {_id:'u4',role:'teacher',teacherId:'t4',...real}
  ];
  const packages=[
    {_id:'p1',studentId:'s1',teacherId:'t2',subject:'英语',status:'active',remainingLessons:4,pendingLessons:1,...real},
    {_id:'p2',studentId:'s1',teacherId:'t3',status:'active',remainingLessons:3,...demo},
    {_id:'p3',studentId:'s1',teacherId:'t1',status:'deleted',remainingLessons:0,...real}
  ];
  const rows=buildMyTeachers({student,teachers,teacherUsers:users,packages,mode:'real'});
  assert.deepEqual(rows.map(row=>row._id),['t2','t4','t1']);
  const selectedRows=rows.filter(row=>row.isSelected);
  const favoriteRow=rows.find(row=>row.isFavorite);
  const packagedRow=rows.find(row=>row._id==='t2');
  assert.equal(selectedRows.length,2);
  assert.equal(selectedRows.every(row=>!row.isFavorite),true);
  assert.equal(packagedRow.canBook,false);
  assert.equal(packagedRow.packageCount,1);
  assert.equal(packagedRow.packages[0].remainingLessons,4);
  assert.equal(favoriteRow._id,'t1');
  assert.equal(favoriteRow.canBook,true);
  assert.equal(favoriteRow.availableSlots[0],'周一 18:00');
  assert.equal(favoriteRow.portfolioVideos.length,1);
  assert.equal(favoriteRow.availabilityLabel,'周一 18:00');
});

test('my teachers isolates demo students, teachers and packages from real mode',()=>{
  const student={_id:'sd',role:'student',favoriteTeacherIds:['td'],selectedTeacherId:'td',...demo};
  const teachers=[{_id:'td',userId:'ud',name:'示例老师',auditStatus:'approved',status:'active',isListed:true,isBlacklisted:false,dispatchPaused:false,...demo}];
  const users=[{_id:'ud',role:'teacher',teacherId:'td',...demo}];
  const packages=[{_id:'pd',studentId:'sd',teacherId:'td',status:'active',remainingLessons:2,...demo}];
  assert.equal(buildMyTeachers({student,teachers,teacherUsers:users,packages,mode:'demo'}).length,1);
  assert.throws(()=>buildMyTeachers({student,teachers,teacherUsers:users,packages,mode:'real'}),/mode|模式/);
});

test('stale, deleted or mismatched teacher accounts are not surfaced in my teachers',()=>{
  const student={_id:'s1',role:'student',favoriteTeacherIds:['t1','t2'],...real};
  const teachers=[
    {_id:'t1',userId:'u1',name:'账号不匹配',status:'active',...real},
    {_id:'t2',userId:'u2',name:'已删除',status:'deleted',...real}
  ];
  const users=[
    {_id:'u1',role:'teacher',teacherId:'different',...real},
    {_id:'u2',role:'teacher',teacherId:'t2',...real}
  ];
  assert.deepEqual(buildMyTeachers({student,teachers,teacherUsers:users,packages:[],mode:'real'}),[]);
});

test('teacher selection supports multiple teachers and cancelling one preserves the others',()=>{
  const added=addSelectedTeacherId({selectedTeacherIds:['t1'],selectedTeacherId:'t1'},'t2');
  assert.deepEqual(added.after,['t1','t2']);
  assert.equal(added.primary,'t2');
  const removed=removeSelectedTeacherId({selectedTeacherIds:added.after,selectedTeacherId:added.primary},'t1');
  assert.deepEqual(removed.after,['t2']);
  assert.equal(removed.primary,'t2');
  const legacy=addSelectedTeacherId({selectedTeacherId:'legacy'},'t2');
  assert.deepEqual(legacy.after,['legacy','t2']);
  const duplicateLegacy=addSelectedTeacherId({selectedTeacherIds:['t1','t1'],selectedTeacherId:'t1'},'t2');
  assert.deepEqual(duplicateLegacy.after,['t1','t2']);
});

test('favorite state toggles independently from selected teacher state',()=>{
  const added=toggleFavoriteTeacherId({favoriteTeacherIds:['t1'],selectedTeacherIds:['t2']},'t2');
  assert.equal(added.isFavorite,true);
  assert.deepEqual(added.after,['t1','t2']);
  const removed=toggleFavoriteTeacherId({favoriteTeacherIds:added.after,selectedTeacherIds:['t2']},'t2');
  assert.equal(removed.isFavorite,false);
  assert.deepEqual(removed.after,['t1']);
  const duplicateFavorite=toggleFavoriteTeacherId({favoriteTeacherIds:['t1','t1']},'t1');
  assert.deepEqual(duplicateFavorite.after,[]);
});
