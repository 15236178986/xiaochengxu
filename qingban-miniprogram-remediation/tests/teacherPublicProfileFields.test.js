const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { sanitizeTeacher } = require('../cloudfunctions/student/teacherProfileSerializer');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('public teacher profile keeps education, degree, experience and specialties without exposing internal fields', () => {
  const teacher = sanitizeTeacher({
    _id: 'teacher-public',
    name: '教师甲',
    education: '硕士研究生',
    degree: '教育学硕士',
    teachingExperience: '五年中小学数学教学经验',
    teachingStyle: '重视启发式教学',
    specialties: ['初中数学', '函数专题'],
    internalGrade: 'A',
    teacherGiftQuota: 20,
    auditStatus: 'approved'
  });

  assert.equal(teacher.education, '硕士研究生');
  assert.equal(teacher.degree, '教育学硕士');
  assert.equal(teacher.teachingExperience, '五年中小学数学教学经验');
  assert.equal(teacher.teachingStyle, '重视启发式教学');
  assert.deepEqual(teacher.specialties, ['初中数学', '函数专题']);
  assert.equal('internalGrade' in teacher, false);
  assert.equal('teacherGiftQuota' in teacher, false);
  assert.equal('auditStatus' in teacher, false);
});

test('teacher profile editor loads, edits and saves the public education and experience fields', () => {
  const js = read('miniprogram/pages/teacher/profile/index.js');
  const wxml = read('miniprogram/pages/teacher/profile/index.wxml');
  const backend = read('cloudfunctions/teacher/index.js');
  const adminDetails = read('miniprogram/pages/admin/teachers/index.wxml');

  for (const field of ['education', 'degree', 'teachingExperience']) {
    assert.match(js, new RegExp(field));
    assert.match(wxml, new RegExp('data-field="' + field + '"'));
    assert.match(backend, new RegExp(field));
  }
  assert.match(wxml, /data-field="specialtiesText"/);
  assert.match(js, /specialties:this\.splitTags\(this\.data\.specialtiesText\)/);
  assert.match(backend, /specialties/);
  for (const field of ['education', 'degree', 'teachingExperience', 'specialties']) {
    assert.ok(adminDetails.includes('selected.' + field), 'admin teacher detail should show selected.' + field);
  }
});

test('student teacher detail renders the public education, degree, experience and specialties', () => {
  const wxml = read('miniprogram/pages/student/detail/index.wxml');
  for (const field of ['education', 'degree', 'teachingExperience', 'specialties']) {
    assert.ok(wxml.includes('teacher.' + field), 'student detail should render teacher.' + field);
  }
});

test('admin teacher detail modal previews public education and portfolio data separately from internal assessment', () => {
  const wxml = read('miniprogram/pages/admin/teachers/index.wxml');
  const js = read('miniprogram/pages/admin/teachers/index.js');
  for (const field of ['education', 'degree', 'teachingExperience']) {
    assert.ok(wxml.includes('selected.' + field), 'admin detail modal should show selected.' + field);
  }
  for (const field of ['specialtiesText', 'publicSubjectsText', 'gradesText', 'portfolioImageCount', 'portfolioVideoCount']) {
    assert.ok(wxml.includes('selected.' + field), 'admin detail modal should show selected.' + field);
  }
  assert.match(js, /specialtiesText:\s*specialties\.join/);
  assert.match(js, /portfolioImageCount:\s*images\.length/);
  assert.match(js, /portfolioVideoCount:\s*videos\.length/);
  assert.ok(wxml.includes('内部评估'), 'internal assessment remains a separate admin-only section');
});


test('teacher portfolio editor accepts share links only and removes video-file upload controls', () => {
  const js = read('miniprogram/pages/teacher/profile/index.js');
  const wxml = read('miniprogram/pages/teacher/profile/index.wxml');
  assert.match(js, /normalizeShareLink/);
  assert.match(js, /extractShareCode/);
  assert.match(wxml, /onAddVideoLink/);
  assert.match(wxml, /外部分享链接/);
  assert.match(js, /count:Math\.min\(remaining,9\)/);
  assert.doesNotMatch(wxml, /bindtap="onChoosePortfolioVideo"|>上传视频文件</);
  assert.doesNotMatch(js, /onChoosePortfolioVideo/);
});

test('student detail and home card display backend platform labels without local URL guessing', () => {
  const js = read('miniprogram/pages/student/detail/index.js');
  const wxml = read('miniprogram/pages/student/detail/index.wxml');
  const card = read('miniprogram/components/cover-card/index.wxml');
  assert.doesNotMatch(js, /inferPlatformHint/);
  assert.match(js, /linkLabel/);
  assert.match(wxml, /item\.linkLabel/);
  assert.match(card, /teacher\.videoLabel/);
  assert.doesNotMatch(card, /试讲预览/);
});


test('admin teacher detail expands the public portfolio media and provider labels', () => {
  const wxml = read('miniprogram/pages/admin/teachers/index.wxml');
  assert.match(wxml, /公开作品集/);
  assert.match(wxml, /selected\.portfolioImages/);
  assert.match(wxml, /selected\.portfolioVideos/);
  assert.match(wxml, /item\.linkLabel/);
  assert.match(wxml, /item\.url/);
});
