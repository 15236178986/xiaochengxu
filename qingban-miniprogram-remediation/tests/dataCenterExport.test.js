const test=require('node:test');
const assert=require('node:assert/strict');
const {CATEGORY_HEADERS,mapDataCenterExportRows,createDataCenterWorkbookBuffer}=require('../cloudfunctions/admin/dataCenterExport');

test('each data center category exports a distinct perspective with audit and receipt version history',()=>{
  const row={bookingId:'b1',studentId:'s1',studentName:'学员甲',studentGrade:'五年级',teacherId:'t1',teacherName:'教师甲',subject:'数学',type:'formal',lessonTag:'formal',status:'completed',scheduledAt:'2026-12-20',createdAt:'2026-12-19',completedAt:'2026-12-20',durationHours:1,packageId:'p1',operationCount:1,lessonLogVersionCount:1,knowledgePoints:'分数',replayLink:'https://video',operationHistory:[{action:'admin_approve'}],lessonLogVersions:[{version:1,submittedAt:'2026-12-20',submittedBy:'t1'}]};
  const studentOrder=mapDataCenterExportRows('studentOrders',[row])[0];
  const teacherOrder=mapDataCenterExportRows('teacherOrders',[row])[0];
  const studentCourse=mapDataCenterExportRows('studentCourses',[row])[0];
  const teacherCourse=mapDataCenterExportRows('teacherCourses',[row])[0];
  assert.equal(studentOrder[1],'s1');
  assert.equal(teacherOrder[1],'t1');
  assert.equal(studentCourse[1],'s1');
  assert.equal(teacherCourse[1],'t1');
  assert.match(studentOrder[15],/admin_approve/);
  assert.match(studentOrder[16],/submittedBy/);
  assert.equal(CATEGORY_HEADERS.studentOrders.length,17);
  assert.equal(CATEGORY_HEADERS.teacherCourses.length,16);
});

test('data center export produces an xlsx buffer and rejects unknown categories',()=>{
  const captured={};
  const XLSX={
    utils:{
      aoa_to_sheet:rows=>({rows}),
      book_new:()=>({sheets:[]}),
      book_append_sheet:(book,sheet,name)=>{book.sheets.push({sheet,name});}
    },
    write:(book,opts)=>Buffer.from(JSON.stringify({sheet:book.sheets[0].name,rows:book.sheets[0].sheet.rows,opts}))
  };
  const buffer=createDataCenterWorkbookBuffer('studentOrders',[{bookingId:'b1'}],XLSX);
  const parsed=JSON.parse(buffer.toString());
  assert.equal(parsed.sheet,'学生订单');
  assert.equal(parsed.opts.bookType,'xlsx');
  assert.equal(parsed.rows.length,2);
  assert.throws(()=>createDataCenterWorkbookBuffer('packages',[],XLSX),/不支持/);
});
