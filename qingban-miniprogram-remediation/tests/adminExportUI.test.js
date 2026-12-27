const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const path = require('node:path');

test('admin XLSX export requests the active filters, downloads the cloud file, and opens it as XLSX', async () => {
  const originalLoad = Module._load;
  const originalPage = global.Page;
  const originalWx = global.wx;
  let page;
  let cloudCall;
  let downloadFileId;
  let openedDocument;
  let toast;

  global.Page = definition => { page = definition; };
  global.wx = {
    cloud: {
      downloadFile(options) {
        downloadFileId = options.fileID;
        options.success({ tempFilePath: '/tmp/qingban-courses.xlsx' });
        if (options.complete) options.complete();
      }
    },
    openDocument(options) {
      openedDocument = options;
      if (options.success) options.success();
    },
    showToast(options) { toast = options; },
    showModal() {}
  };

  Module._load = function(request, parent, isMain) {
    if (request === '../../../utils/api') {
      return {
        callCloud: async (name, args) => {
          cloudCall = { name, args };
          return { ok: true, fileID: 'cloud://env/export.xlsx', count: 3 };
        },
        ensureRole() { return true; },
        isRealAdmin() { return true; },
        formatDateTime() {},
        STATUS_MAP: {},
        TYPE_MAP: {}
      };
    }
    return originalLoad.call(this, request, parent, isMain);
  };

  try {
    const file = path.resolve(__dirname, '../miniprogram/pages/admin/dashboard/index.js');
    delete require.cache[file];
    require(file);
  } finally {
    Module._load = originalLoad;
    global.Page = originalPage;
  }

  const context = {
    data: {
      exporting: false,
      teacherIdx: 1,
      teachers: [{ _id: 'teacher-1' }],
      studentIdx: 1,
      students: [{ _id: 'student-1' }],
      startDate: '2026-12-01',
      endDate: '2026-12-31',
      subject: '数学',
      lessonTag: 'formal',
      status: 'completed'
    },
    setData(patch) { Object.assign(this.data, patch); }
  };

  await page.onExportXlsx.call(context);

  assert.equal(cloudCall.name, 'admin');
  assert.deepEqual(cloudCall.args, {
    action: 'exportXlsx',
    teacherId: 'teacher-1',
    studentId: 'student-1',
    startDate: '2026-12-01',
    endDate: '2026-12-31',
    subject: '数学',
    lessonTag: 'formal',
    status: 'completed'
  });
  assert.equal(downloadFileId, 'cloud://env/export.xlsx');
  assert.equal(openedDocument.filePath, '/tmp/qingban-courses.xlsx');
  assert.equal(openedDocument.fileType, 'xlsx');
  assert.equal(openedDocument.showMenu, true);
  assert.equal(toast.title, '已生成3条记录');
  assert.equal(context.data.exporting, false);

  global.wx = originalWx;
});
