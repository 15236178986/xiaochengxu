const fs = require('node:fs');
const path = 'cloudfunctions/admin/index.js';
let source = fs.readFileSync(path, 'utf8');
const anchor = "    if (action === 'listDemoData') return await demoData.list(db);";
const addition = `${anchor}\n    if (action === 'tagKnownDemoRecords') {\n      if (event.confirm !== true) return { ok: false, message: '需要确认后才能标记示例数据' };\n      return await demoData.tagKnownDemoRecords(db, openid);\n    }`;
if (!source.includes("action === 'tagKnownDemoRecords'")) {
  if (!source.includes(anchor)) throw new Error('admin action insertion point not found');
  source = source.replace(anchor, addition);
}
fs.writeFileSync(path, source);
