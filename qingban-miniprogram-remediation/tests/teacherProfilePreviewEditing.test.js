const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('admin teacher preview shows read-only profile and hides all editing controls', () => {
  const js = read('miniprogram/pages/teacher/profile/index.js');
  const wxml = read('miniprogram/pages/teacher/profile/index.wxml');
  assert.match(js, /canEditProfile:false/);
  assert.doesNotMatch(js, /previewProfileEdit/);
  assert.match(wxml, /只读预览/);
  assert.doesNotMatch(wxml, /bindinput=/);
  assert.doesNotMatch(wxml, /bindtap="onSave"/);
  assert.match(wxml, /wx:if="\{\{canEditProfile\}\}"/);
  assert.match(wxml, /isDemoPreview/);
  assert.match(js, /dataMode==='demo'/);
});

function loadTeacherHandler(db, openid) {
  const originalLoad = Module._load;
  const cloud = { DYNAMIC_CURRENT_ENV:'test-env', init(){}, database(){return db;}, getWXContext(){return {OPENID:openid};} };
  Module._load = function(request,parent,isMain){if(request==='wx-server-sdk')return cloud;return originalLoad.call(this,request,parent,isMain);};
  try { const p=require.resolve('../cloudfunctions/teacher/index'); delete require.cache[p]; return require(p); }
  finally { Module._load=originalLoad; }
}
function createProfileDb(currentUser) {
  const owner={_id:'teacher-user-1',role:'teacher',teacherId:'teacher-1',isDemo:false,dataOrigin:'real'};
  const teacher={_id:'teacher-1',userId:'teacher-user-1',name:'教师甲',education:'本科',subjects:['数学'],isDemo:false,dataOrigin:'real',internalGrade:'A',internalScore:90,teacherGiftQuota:2,auditStatus:'approved'};
  const updates=[];
  const db={command:{},collection(name){
    if(name==='users')return{where(criteria){return{limit(){return{async get(){return{data:criteria._openid===currentUser._openid?[currentUser]:[]};}};}};},doc(id){return{async get(){return{data:id===owner._id?owner:null};}};}};
    if(name==='teachers')return{doc(id){return{async get(){return{data:id===teacher._id?teacher:null};},async update({data}){updates.push(data);Object.assign(teacher,data);return{stats:{updated:1}};}};}};
    throw new Error('unexpected collection '+name);
  }};
  db.runTransaction=async callback=>callback(db);
  return{db,teacher,updates};
}
test('admin cannot update teacher profile even when legacy preview edit flag is supplied',async()=>{
  const admin={_id:'admin-1',_openid:'admin-openid',role:'admin',isDemo:false,dataOrigin:'real'};
  const fixture=createProfileDb(admin),handler=loadTeacherHandler(fixture.db,admin._openid);
  const result=await handler.main({action:'updateProfile',previewTeacherId:'teacher-1',previewProfileEdit:true,education:'不应写入',portfolioVideos:[{id:'v1',title:'不应写入',url:'https://meeting.tencent.com/dm/example'}]});
  assert.equal(result.ok,false);assert.match(result.message,/仅支持查看/);assert.equal(fixture.updates.length,0);assert.equal(fixture.teacher.education,'本科');
});
test('real teacher can still update their own public profile',async()=>{
  const teacherUser={_id:'teacher-user-1',_openid:'teacher-openid',role:'teacher',teacherId:'teacher-1',isDemo:false,dataOrigin:'real'};
  const fixture=createProfileDb(teacherUser),handler=loadTeacherHandler(fixture.db,teacherUser._openid);
  const result=await handler.main({action:'updateProfile',education:'硕士研究生'});
  assert.equal(result.ok,true,result.message);assert.equal(fixture.updates.length,1);assert.equal(fixture.updates[0].education,'硕士研究生');assert.equal(fixture.updates[0].profileEditHistory,undefined);
});

function loadPageConfig(pagePath, app, wxApi) {
  const originalLoad = Module._load;
  const originalPage = global.Page;
  const originalGetApp = global.getApp;
  const originalWx = global.wx;
  let definition;
  global.Page = value => { definition = value; };
  global.getApp = () => app;
  global.wx = wxApi;
  Module._load = function(request, parent, isMain) {
    if (request === '../../../utils/api') return {
      callCloud: async () => ({ ok: true, teacher: { _id: 'teacher-demo', portfolioImages: [], portfolioVideos: [] } }),
      ensureRole: () => true,
      isRealAdmin: () => Boolean(app.globalData.user && app.globalData.user.role === 'admin' && app.globalData.isRealAdmin === true)
    };
    if (request === '../../../utils/cloudMedia') return { resolveCloudMedia: async rows => rows };
    return originalLoad.call(this, request, parent, isMain);
  };
  const resolved = require.resolve(pagePath);
  delete require.cache[resolved];
  require(resolved);
  return {
    definition,
    restore() {
      Module._load = originalLoad;
      global.Page = originalPage;
      global.getApp = originalGetApp;
      global.wx = originalWx;
      delete require.cache[resolved];
    }
  };
}

test('admin demo teacher preview exposes the edit action and opens the separate editor', async () => {
  const app = { globalData: { user: { role: 'admin' }, isRealAdmin: true, dataMode: 'demo', previewTeacherId: 'teacher-demo' } };
  const calls = [];
  const wxApi = { showToast: options => calls.push(['toast', options]), navigateTo: options => calls.push(['navigate', options]), showModal: options => calls.push(['modal', options]) };
  const loaded = loadPageConfig('../miniprogram/pages/teacher/profile/index.js', app, wxApi);
  try {
    const page = { ...loaded.definition, data: { ...loaded.definition.data }, setData(patch) { Object.assign(this.data, patch); } };
    await page.onShow();
    assert.equal(page.data.isRealAdmin, true);
    assert.equal(page.data.canEditProfile, true);
    page.onEditProfile();
    assert.deepEqual(calls.filter(item => item[0] === 'navigate'), [['navigate', { url: '/pages/teacher/profile-edit/index' }]]);
  } finally { loaded.restore(); }
});

test('admin demo teacher preview may enter the separate profile editor', async () => {
  const app = { globalData: { user: { role: 'admin' }, isRealAdmin: true, dataMode: 'demo', previewTeacherId: 'teacher-demo' } };
  const calls = [];
  const wxApi = { showToast: options => calls.push(['toast', options]), navigateBack: options => calls.push(['back', options]), showModal: options => calls.push(['modal', options]) };
  const loaded = loadPageConfig('../miniprogram/pages/teacher/profile-edit/index.js', app, wxApi);
  try {
    const page = { ...loaded.definition, data: { ...loaded.definition.data }, setData(patch) { Object.assign(this.data, patch); } };
    await page.onShow();
    assert.equal(page.data.isRealAdmin, true);
    assert.equal(page.data.canEditProfile, true);
    assert.equal(calls.some(item => item[0] === 'modal'), false);
  } finally { loaded.restore(); }
});
