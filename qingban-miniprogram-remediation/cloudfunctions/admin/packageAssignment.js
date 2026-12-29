function assertNoActivePackageDuplicate(existingPackages,{studentId,teacherId,subject,mode,belongsToMode}){
  const match=(Array.isArray(existingPackages)?existingPackages:[]).find(row=>
    row&&row.status==='active'&&row.studentId===studentId&&row.teacherId===teacherId&&String(row.subject||'')===String(subject||'')&&
    (typeof belongsToMode==='function'?belongsToMode(row,mode):true)
  );
  if(match)throw new Error('该学员、教师和科目已有进行中的课时包，请使用追加录');
  return true;
}
function assertPackageCanReceiveRenewal(pkg,student){
  if(!pkg||pkg.status!=='active')throw new Error('仅进行中的正课课时包可以续课');
  if(pkg.accountFrozen||pkg.frozenAt)throw new Error('该课时包已冻结，不能追加课时');
  if(!student||student.status==='disabled'||student.status==='deleted')throw new Error('学员账号已停用，不能追加课时');
  return true;
}
module.exports={assertNoActivePackageDuplicate,assertPackageCanReceiveRenewal};
