const COLLECTIONS=['users','teachers','teacher_internal','packages','bookings','invite_codes','lesson_log_versions','complaints'];
function classifyMode(row){
 if(!row||typeof row!=='object')return{mode:'unclassified',reason:'记录为空'};
 const hasDemo=typeof row.isDemo==='boolean';
 const hasOrigin=typeof row.dataOrigin==='string'&&row.dataOrigin.length>0;
 if(!hasDemo||!hasOrigin)return{mode:'unclassified',reason:!hasDemo&&!hasOrigin?'缺少isDemo与dataOrigin':!hasDemo?'缺少isDemo':'缺少dataOrigin'};
 const expected=row.isDemo?'demo':'real';
 if(row.dataOrigin!==expected)return{mode:'conflict',reason:'isDemo与dataOrigin标记冲突'};
 return{mode:expected,reason:''};
}
function buildDataClassificationOverview(collectionRows={}){
 const summary={real:0,demo:0,unclassified:0,conflict:0,total:0};
 const collections={};
 const anomalies=[];
 for(const name of COLLECTIONS){
  const rows=Array.isArray(collectionRows[name])?collectionRows[name]:[];
  const counts={real:0,demo:0,unclassified:0,conflict:0,total:rows.length};
  for(const row of rows){
   const classification=classifyMode(row);counts[classification.mode]+=1;summary[classification.mode]+=1;summary.total+=1;
   if(classification.mode==='unclassified'||classification.mode==='conflict'){
    anomalies.push({collection:name,id:row&&row._id||'',name:row&&(row.name||row.code||row.subject||row.studentName||row.teacherName)||'',mode:classification.mode,reason:classification.reason,isDemo:row&&typeof row.isDemo==='boolean'?String(row.isDemo):'缺失',dataOrigin:row&&row.dataOrigin||'缺失',createdAt:row&&(row.createdAt||row.createTime)||''});
   }
  }
  collections[name]=counts;
 }
 return{summary,collections,anomalies};
}
module.exports={COLLECTIONS,classifyMode,buildDataClassificationOverview};
