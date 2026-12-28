const CATEGORY_HEADERS={
  studentOrders:['订单ID','学员ID','学员','年级','教师ID','教师','科目','类型','课程标签','状态','预约时间','创建时间','课时包ID','操作记录数','回执版本数','操作记录JSON','回执版本JSON'],
  teacherOrders:['订单ID','教师ID','教师','学员ID','学员','科目','类型','课程标签','状态','预约时间','创建时间','课时包ID','操作记录数','回执版本数','操作记录JSON','回执版本JSON'],
  studentCourses:['课程ID','学员ID','学员','教师ID','教师','科目','课程标签','状态','上课时间','完成时间','时长(h)','知识点','回放链接','课时包ID','操作记录JSON','回执版本JSON'],
  teacherCourses:['课程ID','教师ID','教师','学员ID','学员','科目','课程标签','状态','上课时间','完成时间','时长(h)','知识点','回放链接','课时包ID','操作记录JSON','回执版本JSON']
};
const SHEET_NAMES={studentOrders:'学生订单',teacherOrders:'教师订单',studentCourses:'学生课程',teacherCourses:'教师课程'};
function versionSummary(versions){
  return JSON.stringify((Array.isArray(versions)?versions:[]).map(row=>({
    version:row.version,submittedAt:row.submittedAt,submittedBy:row.submittedBy,
    operator:row.operator,by:row.by,at:row.at,previousStatus:row.previousStatus,
    reason:row.reason,lessonLog:row.lessonLog||row.snapshot||null,legacy:Boolean(row.legacy)
  })));
}
function historySummary(history){return JSON.stringify(Array.isArray(history)?history:[]);}
function mapDataCenterExportRows(category,rows){
  if(!CATEGORY_HEADERS[category])throw new Error('不支持的数据中心导出分类');
  return (Array.isArray(rows)?rows:[]).map(row=>{
    const common=[
      row.bookingId||'',row.studentId||'',row.studentName||'',row.studentGrade||'',
      row.teacherId||'',row.teacherName||'',row.subject||'',row.type||'',row.lessonTag||'',
      row.status||'',row.scheduledAt||'',row.createdAt||'',row.packageId||'',
      Number(row.operationCount||0),Number(row.lessonLogVersionCount||0),
      historySummary(row.operationHistory),versionSummary(row.lessonLogVersions)
    ];
    if(category==='studentOrders')return common;
    if(category==='teacherOrders')return [
      common[0],common[4],common[5],common[1],common[2],common[6],common[7],common[8],
      common[9],common[10],common[11],common[12],common[13],common[14],common[15],common[16]
    ];
    const course=[
      row.bookingId||'',row.studentId||'',row.studentName||'',row.teacherId||'',row.teacherName||'',
      row.subject||'',row.lessonTag||'',row.status||'',row.scheduledAt||'',row.completedAt||'',
      Number(row.durationHours||1),row.knowledgePoints||'',row.replayLink||'',row.packageId||'',
      historySummary(row.operationHistory),versionSummary(row.lessonLogVersions)
    ];
    if(category==='studentCourses')return course;
    return [
      course[0],course[3],course[4],course[1],course[2],course[5],course[6],course[7],
      course[8],course[9],course[10],course[11],course[12],course[13],course[14],course[15]
    ];
  });
}
function createDataCenterWorkbookBuffer(category,rows,XLSX){
  const headers=CATEGORY_HEADERS[category];
  if(!headers)throw new Error('不支持的数据中心导出分类');
  if(!XLSX||!XLSX.utils||typeof XLSX.write!=='function')throw new Error('XLSX导出组件未正确加载');
  const data=mapDataCenterExportRows(category,rows);
  const worksheet=XLSX.utils.aoa_to_sheet([headers,...data]);
  worksheet['!cols']=headers.map(header=>({wch:Math.max(14,Math.min(32,header.length*2+4))}));
  if(data.length)worksheet['!autofilter']={ref:`A1:${String.fromCharCode(64+headers.length)}${data.length+1}`};
  const workbook=XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook,worksheet,SHEET_NAMES[category]);
  return XLSX.write(workbook,{type:'buffer',bookType:'xlsx',cellDates:false});
}
module.exports={CATEGORY_HEADERS,SHEET_NAMES,mapDataCenterExportRows,createDataCenterWorkbookBuffer};
