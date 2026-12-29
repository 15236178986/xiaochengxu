const test=require('node:test');
const assert=require('node:assert/strict');
const {classifyMode,buildDataClassificationOverview}=require('../cloudfunctions/admin/dataClassification');
test('classification requires both explicit markers and rejects conflicting markers',()=>{
 assert.deepEqual(classifyMode({isDemo:false,dataOrigin:'real'}),{mode:'real',reason:''});
 assert.deepEqual(classifyMode({isDemo:true,dataOrigin:'demo'}),{mode:'demo',reason:''});
 assert.equal(classifyMode({}).mode,'unclassified');
 assert.equal(classifyMode({isDemo:false}).mode,'unclassified');
 assert.equal(classifyMode({isDemo:true,dataOrigin:'real'}).mode,'conflict');
});
test('classification overview counts all records and returns only anomaly metadata for manual review',()=>{
 const result=buildDataClassificationOverview({users:[
  {_id:'u1',isDemo:false,dataOrigin:'real'},
  {_id:'u2',isDemo:true,dataOrigin:'demo'},
  {_id:'u3',name:'Legacy',createdAt:'2026-01-01'},
  {_id:'u4',isDemo:true,dataOrigin:'real',name:'Conflict'}
 ]});
 assert.deepEqual(result.summary,{real:1,demo:1,unclassified:1,conflict:1,total:4});
 assert.equal(result.collections.users.unclassified,1);
 assert.equal(result.anomalies.length,2);
 assert.equal(result.anomalies[0].id,'u3');
 assert.equal(result.anomalies[1].mode,'conflict');
});
