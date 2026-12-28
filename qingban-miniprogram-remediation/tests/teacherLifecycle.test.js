const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { buildTeacherLifecycleUpdate } = require('../cloudfunctions/admin/teacherLifecycle');
const { assertTeacherModeOwnership } = require('../cloudfunctions/admin/teacherModeGuard');

function teacher(overrides={}) {
  const marker={isDemo:false,dataOrigin:'real'};
  const owner={_id:'u1',role:'teacher',teacherId:'t1',...marker};
  return {teacher:{_id:'t1',userId:'u1',auditStatus:'approved',status:'active',isBlacklisted:false,dispatchPaused:false,...marker,...overrides},owner};
}

test('teacher down keeps cooperation active but removes listing and pauses new dispatch',()=>{
  const rows=teacher();
  const patch=buildTeacherLifecycleUpdate(rows.teacher,'down','admin','2026-12-28T10:00:00.000Z','real');
  assert.equal(patch.status,'off');
  assert.equal(patch.cooperationStatus,'active');
  assert.equal(patch.isListed,false);
  assert.equal(patch.dispatchPaused,true);
  assert.equal(patch.auditStatus,undefined);
  assert.equal(patch.operationHistory[0].action,'admin_teacher_down');
});

test('teacher termination records cooperation ended and prevents relisting',()=>{
  const rows=teacher({status:'off',cooperationStatus:'active',dispatchPaused:true,isListed:false});
  const patch=buildTeacherLifecycleUpdate(rows.teacher,'void','admin','now','real');
  assert.equal(patch.status,'voided');
  assert.equal(patch.cooperationStatus,'terminated');
  assert.equal(patch.dispatchPaused,true);
  assert.throws(()=>buildTeacherLifecycleUpdate({...rows.teacher,...patch},'restore','admin','later','real'),/已终止合作/);
});

test('only an eligible downlisted teacher can be restored',()=>{
  const rows=teacher({status:'off',cooperationStatus:'active',dispatchPaused:true,isListed:false});
  const patch=buildTeacherLifecycleUpdate(rows.teacher,'restore','admin','now','real');
  assert.equal(patch.status,'active');
  assert.equal(patch.isListed,true);
  assert.equal(patch.dispatchPaused,false);
  assert.throws(()=>buildTeacherLifecycleUpdate({...rows.teacher,isBlacklisted:true},'restore','admin','now','real'),/不能重新上架/);
});

test('teacher delete is a soft-delete state transition',()=>{
  const rows=teacher();
  const patch=buildTeacherLifecycleUpdate(rows.teacher,'delete','admin','now','real');
  assert.equal(patch.status,'deleted');
  assert.equal(patch.cooperationStatus,'deleted');
  assert.equal(patch.deletedBy,'admin');
  assert.equal(patch.operationHistory[0].action,'admin_soft_delete_teacher');
});

test('teacher mode guard accepts matching real/demo records and rejects cross-mode ownership',()=>{
  for(const mode of ['real','demo']){
    const marker=mode==='demo'?{isDemo:true,dataOrigin:'demo'}:{isDemo:false,dataOrigin:'real'};
    const owner={_id:'u1',role:'teacher',teacherId:'t1',...marker};
    const t={_id:'t1',userId:'u1',...marker};
    assert.equal(assertTeacherModeOwnership({teacher:t,owner},mode),t);
    const wrong={...owner,isDemo:!marker.isDemo,dataOrigin:mode==='demo'?'real':'demo'};
    assert.throws(()=>assertTeacherModeOwnership({teacher:t,owner:wrong},mode),/当前数据模式/);
  }
});

test('admin lifecycle endpoint protects linked bookings and packages before soft deletion',()=>{
  const admin=fs.readFileSync(path.resolve(__dirname,'../cloudfunctions/admin/index.js'),'utf8');
  assert.match(admin,/action === 'setTeacherLifecycle'/);
  assert.match(admin,/assertTeacherInMode\(tx, teacherId\)/);
  assert.match(admin,/where\(\{ teacherId \}\)\.limit\(1\)/);
  assert.match(admin,/buildTeacherLifecycleUpdate/);
});

test('downlisted, terminated and deleted teachers cannot receive new student bookings',()=>{
  const student=fs.readFileSync(path.resolve(__dirname,'../cloudfunctions/student/index.js'),'utf8');
  const isolation=fs.readFileSync(path.resolve(__dirname,'../cloudfunctions/student/dataIsolation.js'),'utf8');
  const demo=fs.readFileSync(path.resolve(__dirname,'../cloudfunctions/admin/demoData.js'),'utf8');
  const teacher=fs.readFileSync(path.resolve(__dirname,'../cloudfunctions/teacher/index.js'),'utf8');
  assert.match(student,/teacher\.status === 'deleted' \|\| teacher\.status === 'voided' \|\| teacher\.status === 'off'/);
  assert.match(isolation,/teacher\.status === 'deleted'/);
  assert.match(demo,/row\.status === 'deleted'/);
  assert.match(teacher,/tRes\.data\.status === 'deleted'/);
});

test('management panel exposes down, restore, terminate and soft-delete actions',()=>{
  const wxml=fs.readFileSync(path.resolve(__dirname,'../miniprogram/pages/admin/teachers/index.wxml'),'utf8');
  const js=fs.readFileSync(path.resolve(__dirname,'../miniprogram/pages/admin/teachers/index.js'),'utf8');
  for(const action of ['down','restore','void','delete']) assert.ok(wxml.includes('data-action="'+action+'"'));
  assert.match(js,/action:'setTeacherLifecycle'/);
});
