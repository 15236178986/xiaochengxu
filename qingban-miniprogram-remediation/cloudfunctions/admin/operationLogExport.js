const HEADERS=['操作对象类型','对象名称','对象编号','操作人','操作人角色','操作时间','操作类型','变更前内容','变更后内容'];
function mapOperationLogRows(rows){
  return (Array.isArray(rows)?rows:[]).map(row=>[
    row.objectType||'',row.objectName||'',row.objectId||'',
    row.operatorName||row.operatorId||'',row.operatorRole||'',
    row.operatedAt||'',row.operationType||'',row.oldContent||'未记录',row.newContent||'未记录'
  ]);
}
function createOperationLogWorkbookBuffer(rows,XLSX){
  if(!XLSX||!XLSX.utils||typeof XLSX.write!=='function')throw new Error('XLSX导出组件未正确加载');
  const data=mapOperationLogRows(rows);
  const sheet=XLSX.utils.aoa_to_sheet([HEADERS,...data]);
  sheet['!cols']=HEADERS.map(x=>({wch:Math.max(14,Math.min(36,x.length*2+4))}));
  if(data.length)sheet['!autofilter']={ref:'A1:I'+(data.length+1)};
  const book=XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book,sheet,'操作记录');
  return XLSX.write(book,{type:'buffer',bookType:'xlsx',cellDates:false});
}
module.exports={HEADERS,mapOperationLogRows,createOperationLogWorkbookBuffer};
