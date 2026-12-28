const test=require('node:test');
const assert=require('node:assert/strict');
const XLSX=require('../cloudfunctions/admin/node_modules/xlsx');
const {HEADERS,mapOperationLogRows,createOperationLogWorkbookBuffer}=require('../cloudfunctions/admin/operationLogExport');

test('operation log export includes object, operator, time, type and old/new content columns',()=>{
  const row={objectType:'学员',objectName:'学员甲',objectId:'s1',operatorName:'管理员甲',operatorRole:'管理员',operatedAt:'2026-12-28T10:00:00.000Z',operationType:'调整试课次数',oldContent:'1',newContent:'2'};
  const values=mapOperationLogRows([row])[0];
  assert.equal(HEADERS.length,9);
  assert.equal(values[2],'s1');
  assert.equal(values[4],'管理员');
  assert.equal(values[7],'1');
  assert.equal(values[8],'2');
});

test('operation log export round-trips as a real XLSX workbook',()=>{
  const buffer=createOperationLogWorkbookBuffer([{objectType:'学员',objectName:'学员甲',objectId:'s1',operatorName:'管理员甲',operatorRole:'管理员',operatedAt:'2026-12-28T10:00:00.000Z',operationType:'调整试课次数',oldContent:'1',newContent:'2'}],XLSX);
  const workbook=XLSX.read(buffer,{type:'buffer'});
  const rows=XLSX.utils.sheet_to_json(workbook.Sheets['操作记录'],{header:1});
  assert.deepEqual(rows[0],HEADERS);
  assert.equal(rows[1][2],'s1');
  assert.equal(rows[1][7],'1');
  assert.equal(rows[1][8],'2');
});
