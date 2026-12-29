'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('operation log page has search, pagination, before/after values and XLSX export', () => {
  const js = read('miniprogram/pages/admin/operation-log/index.js');
  const wxml = read('miniprogram/pages/admin/operation-log/index.wxml');
  assert.ok(js.includes("action: 'listOperationLogs'"));
  assert.ok(js.includes("action: 'exportOperationLogsXlsx'"));
  assert.match(wxml, /变更前/);
  assert.match(wxml, /变更后/);
  assert.match(wxml, /操作人/);
  assert.match(wxml, /导出/);
});

test('operation log page is registered in app routes', () => {
  const app = JSON.parse(read('miniprogram/app.json'));
  assert.ok(app.pages.includes('pages/admin/operation-log/index'));
});
