const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

test('demo manager always clears loading and busy state after cloud errors', async () => {
  const originalLoad = Module._load;
  const originalPage = global.Page;
  const originalWx = global.wx;
  let page;
  let modal;
  const context = {
    data: { loading: false, busy: false, groups: [], summary: {} },
    setData(patch) { Object.assign(this.data, patch); }
  };

  global.Page = definition => { page = definition; };
  global.wx = {
    showModal(options) { modal = options; }
  };
  Module._load = function(request, parent, isMain) {
    if (request === '../../../utils/api') {
      return {
        ensureRole() { return true; },
        callCloud: async (_name, args) => {
          if (args.action === 'listDemoData') throw new Error('simulated list failure');
          if (args.action === 'tagKnownDemoRecords') throw new Error('simulated tag failure');
          throw new Error('unexpected action');
        }
      };
    }
    return originalLoad.call(this, request, parent, isMain);
  };

  try {
    const file = require.resolve('../miniprogram/pages/admin/examples/index');
    delete require.cache[file];
    require(file);

    await page.loadData.call(context);
    assert.equal(context.data.loading, false);

    page.onTagKnown.call(context);
    assert.equal(typeof modal.success, 'function');
    await modal.success({ confirm: true });
    assert.equal(context.data.busy, false);
  } finally {
    Module._load = originalLoad;
    global.Page = originalPage;
    global.wx = originalWx;
  }
});

test('demo manager disables destructive actions while a request is active', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const wxml = fs.readFileSync(path.resolve(__dirname, '../miniprogram/pages/admin/examples/index.wxml'), 'utf8');
  assert.match(wxml, /loading="{{busy}}" disabled="{{busy}}" bindtap="onTagKnown"/);
  assert.match(wxml, /loading="{{busy}}" disabled="{{busy}}" bindtap="onDeleteAll"/);
});


test('demo manager explains partial cleanup counts and refreshes remaining records', async () => {
  const originalLoad = Module._load;
  const originalPage = global.Page;
  const originalWx = global.wx;
  const modals = [];
  let page;
  const cloudCalls = [];
  const context = {
    data: { loading: false, busy: false, groups: [], summary: {}, viewMode: 'demo' },
    setData(patch) { Object.assign(this.data, patch); }
  };

  global.Page = definition => { page = definition; };
  global.wx = {
    showModal(options) { modals.push(options); }
  };
  Module._load = function(request, parent, isMain) {
    if (request === '../../../utils/api') {
      return {
        ensureRole() { return true; },
        callCloud: async (_name, args) => {
          cloudCalls.push(args.action);
          if (args.action === 'previewDeleteDemoData') {
            return { ok: true, blocked: false, summary: { users: 1, teachers: 1 } };
          }
          if (args.action === 'deleteDemoData') {
            return {
              ok: false,
              blocked: false,
              partial: true,
              deleted: { users: 0, teachers: 0, packages: 1, bookings: 1 },
              failed: { collection: 'teachers', id: 'teacher-broken', message: 'write conflict' },
              remaining: { users: 1, teachers: 1 },
              remainingError: null,
              message: '清理部分完成，已停止。'
            };
          }
          if (args.action === 'listDemoData') {
            return {
              ok: true,
              items: { users: [{ _id: 'left-user', name: '剩余示例账号' }] },
              summary: { users: 1 }
            };
          }
          throw new Error('unexpected action: ' + args.action);
        }
      };
    }
    return originalLoad.call(this, request, parent, isMain);
  };

  try {
    const file = require.resolve('../miniprogram/pages/admin/examples/index');
    delete require.cache[file];
    require(file);
    context.loadData = page.loadData;

    await page.onDeleteAll.call(context);
    assert.equal(modals[0].title, '清理影响预览');
    await modals[0].success({ confirm: true });

    const resultModal = modals[modals.length - 1];
    assert.equal(resultModal.title, '清理部分完成');
    assert.match(resultModal.content, /已删除/);
    assert.match(resultModal.content, /示例课时包：1 条/);
    assert.match(resultModal.content, /失败记录：教师资料/);
    assert.match(resultModal.content, /teacher-broken/);
    assert.match(resultModal.content, /剩余/);
    assert.equal(context.data.groups.some(group => group.items.some(item => item._id === 'left-user')), true);
    assert.deepEqual(cloudCalls, ['previewDeleteDemoData', 'deleteDemoData', 'listDemoData']);
  } finally {
    Module._load = originalLoad;
    global.Page = originalPage;
    global.wx = originalWx;
  }
});
