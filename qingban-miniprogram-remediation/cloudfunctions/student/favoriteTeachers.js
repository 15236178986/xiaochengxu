function toggleFavoriteTeacherIds(currentIds, teacherId) {
  const id=String(teacherId||'').trim();
  if(!id)throw new Error('缺少教师ID');
  const ids=[...new Set((Array.isArray(currentIds)?currentIds:[]).map(value=>String(value||'').trim()).filter(Boolean))];
  const exists=ids.includes(id);
  return {favoriteTeacherIds:exists?ids.filter(value=>value!==id):[...ids,id],isFavorite:!exists};
}
function getFavoriteTeachers(currentIds,teachers) {
  const byId=new Map((Array.isArray(teachers)?teachers:[]).filter(Boolean).map(teacher=>[teacher._id,teacher]));
  return [...new Set((Array.isArray(currentIds)?currentIds:[]).map(value=>String(value||'').trim()).filter(Boolean))]
    .map(id=>byId.get(id)).filter(Boolean)
    .map(teacher=>({...teacher,isFavorite:true}));
}
module.exports={toggleFavoriteTeacherIds,getFavoriteTeachers};
