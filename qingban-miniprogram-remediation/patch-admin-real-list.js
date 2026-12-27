const fs=require('node:fs');const p='cloudfunctions/admin/index.js';let s=fs.readFileSync(p,'utf8');
s=s.replace("const bookings = (res.data || []).sort((a, b)","const bookings = (res.data || []).filter((b) => !isDemoRecord(b)).sort((a, b)");
s=s.replace("let list = bRes.data || [];","let list = (bRes.data || []).filter((b) => !isDemoRecord(b));");
fs.writeFileSync(p,s);
