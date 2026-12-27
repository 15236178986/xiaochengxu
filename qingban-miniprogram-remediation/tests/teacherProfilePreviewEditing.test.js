const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('admin teacher preview exposes the same public profile editor and save controls', () => {
  const js = read('miniprogram/pages/teacher/profile/index.js');
  const wxml = read('miniprogram/pages/teacher/profile/index.wxml');
  assert.match(js, /canEditProfile/);
  assert.match(js, /previewProfileEdit:this\.data\.isRealAdmin===true/);
  assert.match(wxml, /canEditProfile/);
  assert.match(wxml, /bindtap="onSave"/);
  assert.match(wxml, /bindtap="onChoosePortfolioImages"/);
  assert.match(wxml, /bindtap="onAddVideoLink"/);
  assert.match(wxml, /管理员预览编辑模式/);
  assert.doesNotMatch(wxml, /wx:if="{{!isRealAdmin}}"/);
});

test('teacher preview update is narrowly authorized and writes an admin audit trail', () => {
  const backend = read('cloudfunctions/teacher/index.js');
  const start = backend.indexOf("if (action === 'updateProfile')");
  const end = backend.indexOf("if (action === 'listStudents')", start);
  const block = backend.slice(start, end);
  assert.match(block, /previewProfileEdit/);
  assert.match(block, /profileEditHistory/);
  assert.match(block, /user\._id/);
  assert.match(block, /isPreviewAdmin/);
  assert.match(block, /updateData/);
});

function loadAdminPreviewHandler(db) {
  const originalLoad = Module._load;
  const cloud = { DYNAMIC_CURRENT_ENV:'test-env', init(){}, database(){return db;}, getWXContext(){return {OPENID:'admin-openid'};} };
  Module._load = function(request,parent,isMain){ if(request==='wx-server-sdk')return cloud; return originalLoad.call(this,request,parent,isMain); };
  try { const p=require.resolve('../cloudfunctions/teacher/index'); delete require.cache[p]; return require(p); }
  finally { Module._load=originalLoad; }
}
function createAdminPreviewDb() {
  const admin={_id:'admin-1',_openid:'admin-openid',role:'admin',isDemo:false,dataOrigin:'real'};
  const owner={_id:'teacher-user-1',role:'teacher',teacherId:'teacher-1',isDemo:false,dataOrigin:'real'};
  const teacher={_id:'teacher-1',userId:'teacher-user-1',name:'教师甲',education:'本科',subjects:['数学'],isDemo:false,dataOrigin:'real',internalGrade:'A',internalScore:90,teacherGiftQuota:2,auditStatus:'approved'};
  const updates=[];
  const db={command:{},collection(name){
    if(name==='users')return {where(criteria){return{limit(){return{async get(){return{data:criteria._openid===admin._openid?[admin]:[]};}};}};},doc(id){return{async get(){return{data:id===owner._id?owner:null};}};}};
    if(name==='teachers')return{doc(id){return{async get(){return{data:id===teacher._id?teacher:null};},async update({data}){updates.push(data);Object.assign(teacher,data);return{stats:{updated:1}};}};}};
    throw new Error('unexpected collection '+name);
  }};
  return {db,teacher,updates};
}

test('admin teacher preview can save public profile fields and records the admin actor', async () => {
  const fixture=createAdminPreviewDb(),handler=loadAdminPreviewHandler(fixture.db);
  const result=await handler.main({action:'updateProfile',previewTeacherId:'teacher-1',previewProfileEdit:true,education:'硕士研究生',portfolioVideos:[{id:'v1',title:'公开课',url:'https://meeting.tencent.com/dm/example'}],internalGrade:'S',teacherGiftQuota:99,auditStatus:'rejected'});
  assert.equal(result.ok,true,result.message);
  assert.equal(fixture.updates.length,1);
  const saved=fixture.updates[0];
  assert.equal(saved.education,'硕士研究生');
  assert.equal(saved.portfolioVideos.length,1);
  assert.equal(saved.internalGrade,undefined);
  assert.equal(saved.teacherGiftQuota,undefined);
  assert.equal(saved.auditStatus,undefined);
  assert.equal(saved.profileEditHistory[0].by,'admin-1');
  assert.ok(saved.profileEditHistory[0].fields.includes('education'));
});

test('admin teacher preview cannot update profile without the dedicated edit flag', async () => {
  const fixture=createAdminPreviewDb(),handler=loadAdminPreviewHandler(fixture.db);
  const result=await handler.main({action:'updateProfile',previewTeacherId:'teacher-1',education:'不应写入'});
  assert.equal(result.ok,false);
  assert.equal(fixture.updates.length,0);
});
