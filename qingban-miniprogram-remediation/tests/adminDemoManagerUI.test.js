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
