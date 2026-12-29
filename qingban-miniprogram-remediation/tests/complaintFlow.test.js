const test = require('node:test');
const assert = require('node:assert/strict');
const { buildComplaintRecord } = require('../cloudfunctions/student/complaintFlow');

const student = {_id:'s-demo',role:'student',name:'示例学员',isDemo:true,dataOrigin:'demo'};
const teacher = {_id:'t-demo',name:'示例老师',isDemo:true,dataOrigin:'demo'};
const booking = {_id:'b-demo',studentId:'s-demo',teacherId:'t-demo',subject:'数学',scheduledAt:'2026-12-30T10:00:00.000Z',isDemo:true,dataOrigin:'demo'};

test('complaint is bound to the exact booking, student and booking teacher',()=>{
  const row=buildComplaintRecord({student,booking,teacher,problemType:'课堂质量',description:'课堂内容与约定不符',mode:'demo',now:'2026-12-29T10:00:00.000Z'});
  assert.equal(row.bookingId,'b-demo');
  assert.equal(row.studentId,'s-demo');
  assert.equal(row.teacherId,'t-demo');
  assert.equal(row.dataOrigin,'demo');
  assert.equal(row.status,'pending');
});

test('complaint rejects a client-substituted teacher or a booking owned by another student',()=>{
  assert.throws(()=>buildComplaintRecord({student,booking:{...booking,studentId:'s-other'},teacher,problemType:'其他',description:'具体问题',mode:'demo'}),/不属于当前学员/);
  assert.throws(()=>buildComplaintRecord({student,booking,teacher:{...teacher,_id:'t-other'},problemType:'其他',description:'具体问题',mode:'demo'}),/关联不匹配/);
});

test('complaint rejects missing problem details and invalid categories',()=>{
  assert.throws(()=>buildComplaintRecord({student,booking,teacher,problemType:'随便选',description:'具体问题',mode:'demo'}),/问题类型/);
  assert.throws(()=>buildComplaintRecord({student,booking,teacher,problemType:'其他',description:'',mode:'demo'}),/具体问题/);
});

test('complaint rejects any real/demo mixed association',()=>{
  assert.throws(()=>buildComplaintRecord({student,booking:{...booking,isDemo:false,dataOrigin:'real'},teacher,problemType:'其他',description:'具体问题',mode:'demo'}),/示例数据/);
});
