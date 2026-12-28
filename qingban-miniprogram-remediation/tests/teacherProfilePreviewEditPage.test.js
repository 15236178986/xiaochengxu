const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const Module=require('node:module');
const root=path.resolve(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
function loadPage(relativePath,{realAdmin=false,dataMode='real',cloudResult={ok:true}}={}){
 const originalLoad=Module._load;let page;
 const calls={navigateTo:[],navigateBack:[],showModal:[],cloud:[]};
 const api={callCloud:async(name,payload)=>{calls.cloud.push({name,payload});return cloudResult;},ensureRole:()=>true,isRealAdmin:()=>realAdmin};
 const cloudMedia={resolveCloudMedia:async rows=>rows||[]};
 global.Page=value=>{page=value;};
 global.getApp=()=>({globalData:{previewTeacherId:realAdmin?'teacher-1':'',dataMode}});
 global.wx={navigateTo:value=>calls.navigateTo.push(value),navigateBack:value=>calls.navigateBack.push(value),reLaunch:value=>calls.navigateBack.push({reLaunch:value}),showModal:value=>calls.showModal.push(value),showToast(){},cloud:{uploadFile:async()=>({fileID:'cloud://test/image'})}};
 Module._load=function(request,parent,isMain){
  if(request==='../../../utils/api')return api;
  if(request==='../../../utils/cloudMedia')return cloudMedia;
  if(request==='../../../utils/linkProviders')return{normalizeExternalLink:value=>value,extractShareCode:()=>'',detectProvider:()=>({key:'external',label:'外部链接'})};
  return originalLoad.call(this,request,parent,isMain);
 };
 try{const absolute=path.join(root,relativePath);delete require.cache[require.resolve(absolute)];require(absolute);}
 finally{Module._load=originalLoad;delete global.Page;}
 return{page,calls};
}
test('profile editor is registered and preview/edit templates have separate responsibilities',()=>{
 const app=JSON.parse(read('miniprogram/app.json'));assert.ok(app.pages.includes('pages/teacher/profile-edit/index'));
 const preview=read('miniprogram/pages/teacher/profile/index.wxml'),editor=read('miniprogram/pages/teacher/profile-edit/index.wxml');
 assert.doesNotMatch(preview,/<input\b|<textarea\b|bindinput=/);assert.match(preview,/教师资料预览/);assert.match(preview,/bindtap="onEditProfile"/);
 assert.ok(editor.indexOf('教学形象照片')<editor.indexOf('多条授课视频'));assert.ok(editor.indexOf('多条授课视频')<editor.indexOf('基本教学信息'));
 assert.match(editor,/onChoosePortfolioImages/);assert.match(editor,/onAddVideoLink/);assert.match(editor,/bindtap="onSave"/);
});
test('teacher own profile reloads and keeps the separate editor enabled',async()=>{
 const {page,calls}=loadPage('miniprogram/pages/teacher/profile/index.js',{cloudResult:{ok:true,teacher:{_id:'teacher-1',name:'教师甲',education:'硕士',portfolioImages:[],portfolioVideos:[]}}});
 page.setData=patch=>{page.data={...page.data,...patch};};page.data={canEditProfile:true,isRealAdmin:false};
 await page.onShow.call(page);assert.equal(calls.cloud.length,1);assert.equal(calls.cloud[0].payload.action,'getDashboard');assert.equal(page.data.canEditProfile,true);assert.equal(page.data.name,'教师甲');
});
test('teacher preview navigates to the independent editor page',()=>{
 const {page,calls}=loadPage('miniprogram/pages/teacher/profile/index.js');page.data={isRealAdmin:false,canEditProfile:true};page.onEditProfile.call(page);
 assert.deepEqual(calls.navigateTo,[{url:'/pages/teacher/profile-edit/index'}]);
});
test('admin preview cannot open the teacher editor page',()=>{
 const {page,calls}=loadPage('miniprogram/pages/teacher/profile-edit/index.js',{realAdmin:true});page.onShow.call(page);
 assert.equal(calls.showModal.length,1);assert.match(calls.showModal[0].content,/只读/);assert.equal(calls.cloud.length,0);
});
test('successful teacher profile save returns to the preview page',async()=>{
 const {page,calls}=loadPage('miniprogram/pages/teacher/profile-edit/index.js',{cloudResult:{ok:true}});
 page.setData=patch=>{page.data={...page.data,...patch};};
 page.data={canEditProfile:true,isRealAdmin:false,saving:false,portfolioImages:[{id:'image-1',url:'cloud://env/image',title:'课堂照片'}],portfolioVideos:[{id:'video-1',title:'公开课',url:'https://meeting.tencent.com/dm/demo'}],schoolTag:'师范大学',gradeYear:'研一',education:'硕士',degree:'教育学硕士',teachingExperience:'教学经历',specialtiesText:'数学',subjectsText:'数学',gradesText:'初中',tagline:'教学亮点',bio:'教学风格',slotsText:'周末',highlightsText:'耐心'};
 await page.onSave.call(page);assert.equal(calls.cloud.length,1);assert.equal(calls.cloud[0].payload.action,'updateProfile');assert.equal(calls.cloud[0].payload.portfolioImages.length,1);assert.equal(calls.cloud[0].payload.portfolioVideos.length,1);assert.deepEqual(calls.navigateBack,[{delta:1}]);
});
