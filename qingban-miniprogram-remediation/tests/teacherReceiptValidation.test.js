const test=require('node:test');
const assert=require('node:assert/strict');
const {normalizeLessonReceipt}=require('../cloudfunctions/teacher/receiptValidation');
const complete={dateDuration:'2026-12-29 19:00-20:00',knowledgePoints:'分数应用',performanceTags:['专注认真'],performanceNote:'能独立完成题目',weakPoints:'审题速度较慢',homework:'完成练习册第3页',nextPlan:'复习错题',replayLink:'meeting.tencent.com/abc123?pwd=AB12',replayCode:''};
test('teacher receipt requires all class information and feedback fields and normalizes supported bare links',()=>{
 const result=normalizeLessonReceipt(complete);
 assert.equal(result.replayLink,'https://meeting.tencent.com/abc123?pwd=AB12');
 assert.equal(result.replayCode,'AB12');
 assert.equal(result.linkLabel,'腾讯会议回放');
});
test('teacher receipt rejects missing fields and empty performance tags',()=>{
 for(const field of ['dateDuration','knowledgePoints','performanceNote','weakPoints','homework','nextPlan','replayLink']){
  const copy={...complete,[field]:''};
  assert.throws(()=>normalizeLessonReceipt(copy),/必填项/);
 }
 assert.throws(()=>normalizeLessonReceipt({...complete,performanceTags:[]}),/课堂表现标签/);
});
test('teacher receipt rejects invalid URLs and does not treat them as replay links',()=>{
 assert.throws(()=>normalizeLessonReceipt({...complete,replayLink:'not a link'}),/有效的腾讯会议\/网盘回放链接/);
});
