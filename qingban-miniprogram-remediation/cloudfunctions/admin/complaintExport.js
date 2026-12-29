const HEADERS=['投诉编号','学员','教师','约课编号','科目','问题类型','问题描述','状态','提交时间','处理时间','处理记录'];
function mapComplaintExportRows(rows){
  return (Array.isArray(rows)?rows:[]).map(row=>[
    String(row._id||''),String(row.studentName||''),String(row.teacherName||''),String(row.bookingId||''),
    String(row.subject||''),String(row.problemType||''),String(row.description||''),
    row.status==='pending'?'待处理':row.status==='processing'?'处理中':row.status==='resolved'?'已处理':String(row.status||''),
    String(row.createdAt||''),String(row.handledAt||''),String(row.resolutionNote||'')
  ]);
}
function buildComplaintWorkbookBuffer(rows,XLSX){
  if(!XLSX||!XLSX.utils||typeof XLSX.write!=='function')throw new Error('XLSX引擎不可用');
  const sheet=XLSX.utils.aoa_to_sheet([HEADERS,...mapComplaintExportRows(rows)]);
  const workbook=XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook,sheet,'投诉登记');
  return XLSX.write(workbook,{bookType:'xlsx',type:'buffer'});
}
module.exports={HEADERS,mapComplaintExportRows,buildComplaintWorkbookBuffer};
