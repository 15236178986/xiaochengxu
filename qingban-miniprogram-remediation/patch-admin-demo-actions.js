const fs=require('node:fs');const p='cloudfunctions/admin/index.js';let s=fs.readFileSync(p,'utf8');
if(!s.includes("require('./demoData')"))s=s.replace('const lessonFlow = require("./lessonFlow");',`const lessonFlow = require("./lessonFlow");
const demoData = require("./demoData");`);
if(!s.includes("action === 'listDemoData'"))s=s.replace("    const adminUser = await requireAdmin(openid);",`    const adminUser = await requireAdmin(openid);
    if (action === 'listDemoData') return await demoData.list(db);
    if (action === 'tagKnownDemoRecords') { if (event.confirm !== true) return {ok:false,message:'需要确认后才能标记示例数据'}; return await demoData.tagKnownDemoRecords(db, openid); }
    if (action === 'deleteDemoData') { if (event.confirm !== true) return {ok:false,message:'需要明确确认后才能清理示例数据'}; return await demoData.deleteAll(db, openid); }`);
fs.writeFileSync(p,s);
