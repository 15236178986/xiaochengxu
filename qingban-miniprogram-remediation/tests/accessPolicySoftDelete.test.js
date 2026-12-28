const test=require('node:test');
const assert=require('node:assert/strict');
const {isLoginAllowed}=require('../cloudfunctions/auth/accessPolicy');

test('soft-deleted student and teacher accounts cannot log in',()=>{
  assert.equal(isLoginAllowed({role:'student',status:'active',isDemo:false,dataOrigin:'real'}),true);
  assert.equal(isLoginAllowed({role:'student',status:'deleted',isDemo:false,dataOrigin:'real'}),false);
  assert.equal(isLoginAllowed({role:'teacher',status:'deleted',isDemo:false,dataOrigin:'real'}),false);
});
