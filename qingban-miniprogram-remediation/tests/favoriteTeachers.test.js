const test=require('node:test');
const assert=require('node:assert/strict');
const {toggleFavoriteTeacherIds,getFavoriteTeachers}=require('../cloudfunctions/student/favoriteTeachers');

test('favorite teacher selection toggles idempotently and removes duplicates',()=>{
  const added=toggleFavoriteTeacherIds(['t1','t1'],'t2');
  assert.deepEqual(added.favoriteTeacherIds,['t1','t2']);
  assert.equal(added.isFavorite,true);
  const removed=toggleFavoriteTeacherIds(added.favoriteTeacherIds,'t1');
  assert.deepEqual(removed.favoriteTeacherIds,['t2']);
  assert.equal(removed.isFavorite,false);
});

test('my teachers list preserves saved order and only returns saved teacher records',()=>{
  const rows=getFavoriteTeachers(['t2','t1','missing'],[
    {_id:'t1',name:'教师甲'},{_id:'t2',name:'教师乙'},{_id:'t3',name:'教师丙'}
  ]);
  assert.deepEqual(rows.map(row=>row._id),['t1','t2']);
  assert.ok(rows.every(row=>row.isFavorite===true));
});
