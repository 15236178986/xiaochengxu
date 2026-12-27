const fs=require('node:fs');
for(const name of ['users','teachers','packages','bookings','invite_codes','teacher_internal']){
 const file=`db-init/${name}.json`;
 const rows=JSON.parse(fs.readFileSync(file,'utf8'));
 for(const row of rows){row.isDemo=true;row.dataOrigin='demo';}
 fs.writeFileSync(file,JSON.stringify(rows,null,2));
}
console.log('tagged demo seed files');
