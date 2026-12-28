'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const forbiddenStudentTeacherWxml = ['价格', '参考价', '5星', '五星', '评分', '可退费', '不可退费', '_openid', 'referencePrice', 'internalRating', 'https://', 'http://'];

let issues = 0;
let jsonChecked = 0;
let jsChecked = 0;
let wxmlScanned = 0;

function walk(dir, cb) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, cb);
    } else {
      cb(full);
    }
  }
}

walk(root, (file) => {
  const rel = path.relative(root, file);
  if (file.endsWith('.json')) {
    try {
      JSON.parse(fs.readFileSync(file, 'utf8'));
      jsonChecked += 1;
    } catch (e) {
      console.error(`JSON ERROR: ${rel} -> ${e.message}`);
      issues += 1;
    }
  }
  if (file.endsWith('.js')) {
    try {
      execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
      jsChecked += 1;
    } catch (e) {
      console.error(`JS SYNTAX ERROR: ${rel} -> ${e.stderr ? e.stderr.toString() : e.message}`);
      issues += 1;
    }
  }
  if (file.endsWith('.wxml') && (rel.includes('pages/student/') || rel.includes('pages/teacher/') || rel.includes('components/video-card/'))) {
    wxmlScanned += 1;
    const text = fs.readFileSync(file, 'utf8');
    for (const word of forbiddenStudentTeacherWxml) {
      if (text.includes(word)) {
        console.error(`COMPLIANCE HIT: ${rel} contains forbidden token "${word}"`);
        issues += 1;
      }
    }
  }
});

console.log(`Static scan complete: ${jsonChecked} JSON validated, ${jsChecked} JS syntax-checked, ${wxmlScanned} WXML compliance-scanned, ${issues} issues.`);
process.exit(issues > 0 ? 1 : 0);
