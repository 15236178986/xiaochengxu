const fs=require('node:fs');const p='cloudfunctions/admin/demoData.js';let s=fs.readFileSync(p,'utf8');
const add=`const KNOWN_DEMO_IDS={users:['user_admin_demo','user_student_001','user_student_002','user_teacher_001','user_teacher_002','user_teacher_003'],teachers:['teacher_001','teacher_002','teacher_003'],packages:['pkg_001','pkg_002'],bookings:['bkg_001','bkg_002','bkg_003'],invite_codes:['code_demo_001','code_demo_002','code_demo_003'],teacher_internal:['ti_teacher_001','ti_teacher_002','ti_teacher_003']};
async function tagKnownDemoRecords(db,openid){const counts={};for(const [name,ids] of Object.entries(KNOWN_DEMO_IDS)){let n=0;for(const id of ids){try{const ref=db.collection(name).doc(id),r=await ref.get();if(!r.data||r.data._openid===openid)continue;await ref.update({data:{isDemo:true,dataOrigin:'demo',demoTaggedAt:new Date().toISOString()}});n++;}catch(e){}}counts[name]=n;}return {ok:true,tagged:counts,message:'已标记已知示例记录；当前管理员账号已跳过'};}
`;
s=s.replace('async function list(db) {',add+'async function list(db) {');
s=s.replace('module.exports={isDemo,list,deleteAll};','module.exports={isDemo,list,deleteAll,tagKnownDemoRecords};');fs.writeFileSync(p,s);
