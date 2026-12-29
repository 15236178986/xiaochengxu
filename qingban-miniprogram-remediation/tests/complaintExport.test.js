const test=require('node:test');
const assert=require('node:assert/strict');
const XLSX=require('../cloudfunctions/admin/node_modules/xlsx');
const {HEADERS,mapComplaintExportRows,buildComplaintWorkbookBuffer}=require('../cloudfunctions/admin/complaintExport');

test('complaint export maps linked booking, parties, issue and handling fields to Chinese columns',()=>{
  const rows=mapComplaintExportRows([{_id:'c1',studentName:'学员甲',teacherName:'教师乙',bookingId:'b1',subject:'数学',problemType:'课堂质量',description:'具体问题',status:'resolved',createdAt:'2026-12-29',handledAt:'2026-12-30',resolutionNote:'已联系双方'}]);
  assert.equal(HEADERS.length,11);
  assert.equal(rows[0][3],'b1');
  assert.equal(rows[0][7],'已处理');
  assert.equal(rows[0][10],'已联系双方');
});

test('complaint export is a real readable XLSX workbook and formula-like text remains a string',()=>{
  const buffer=buildComplaintWorkbookBuffer([{_id:'c1',description:'=HYPERLINK("https://bad.example")',status:'pending'}],XLSX);
  const workbook=XLSX.read(buffer,{type:'buffer'});
  const sheet=workbook.Sheets['投诉登记'];
  assert.ok(sheet);
  assert.equal(XLSX.utils.sheet_to_json(sheet,{header:1})[0][0],'投诉编号');
  assert.equal(sheet.A2.v,'c1');
  assert.equal(sheet.G2.t,'s');
  assert.equal(sheet.G2.f,undefined);
});
