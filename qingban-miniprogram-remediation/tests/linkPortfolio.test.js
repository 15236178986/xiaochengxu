'use strict';

// 作品集按"腾讯会议 / 网盘链接"处理：识别平台、拒绝新的云存储文件、保留历史条目。
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');

const links = require('../shared/linkProviders');
const { loadCloudFunction } = require('./support/fakeCloud');

const TEACHER_OPENID = 'openid-real-teacher';

test('平台识别覆盖腾讯会议与常见网盘', () => {
  assert.strictEqual(links.detectProvider('https://meeting.tencent.com/dm/abc123').label, '腾讯会议回放');
  assert.strictEqual(links.detectProvider('pan.baidu.com/s/1AbCd').label, '百度网盘');
  assert.strictEqual(links.detectProvider('https://www.alipan.com/s/xyz').label, '阿里云盘');
  assert.strictEqual(links.detectProvider('https://pan.quark.cn/s/1234').label, '夸克网盘');
  assert.strictEqual(links.detectProvider('https://share.weiyun.com/abcd').label, '腾讯微云');
  assert.strictEqual(links.detectProvider('https://example.com/a.mp4').label, '外部链接');
});

test('无协议头的分享链接自动补 https，异常输入直接拒绝', () => {
  assert.strictEqual(links.normalizeExternalLink('meeting.tencent.com/dm/abc'), 'https://meeting.tencent.com/dm/abc');
  assert.strictEqual(links.normalizeExternalLink(''), '');
  assert.strictEqual(links.normalizeExternalLink('cloud://env.bucket/a.mp4'), '');
  assert.strictEqual(links.normalizeExternalLink('javascript:alert(1)'), '');
  assert.strictEqual(links.normalizeExternalLink('x'.repeat(700)), '');
});

function seed(overrides = {}) {
  return Object.assign({
    users: [
      { _id: 'u_tch_real', _openid: TEACHER_OPENID, role: 'teacher', teacherId: 't_real_01', name: '王老师', dataOrigin: 'real', isDemo: false }
    ],
    teachers: [
      { _id: 't_real_01', userId: 'u_tch_real', name: '王老师', subjects: ['数学'], auditStatus: 'approved', portfolioImages: [], portfolioVideos: [], dataOrigin: 'real', isDemo: false }
    ],
    teacher_internal: [], packages: [], bookings: [], invite_codes: [], lesson_log_versions: [], app_config: []
  }, overrides);
}

function boot(overrides) {
  return loadCloudFunction(path.resolve(__dirname, '../cloudfunctions/teacher/index.js'), {
    seed: seed(overrides),
    openid: TEACHER_OPENID
  });
}

test('教师保存腾讯会议/网盘链接：入库并记录平台', async () => {
  const { mod, store } = boot();
  const res = await mod.main({
    action: 'updateProfile',
    portfolioVideos: [
      { id: 'v1', title: '函数专题回放', url: 'meeting.tencent.com/dm/abc123', duration: '45分钟' },
      { id: 'v2', title: '网盘合集', url: 'https://pan.baidu.com/s/1AbCd', code: 'x9k2' }
    ]
  });
  assert.strictEqual(res.ok, true);
  const teacher = store.data.teachers.find(row => row._id === 't_real_01');
  assert.strictEqual(teacher.portfolioVideos.length, 2);
  assert.strictEqual(teacher.portfolioVideos[0].url, 'https://meeting.tencent.com/dm/abc123');
  assert.strictEqual(teacher.portfolioVideos[0].linkProvider, 'tencent_meeting');
  assert.strictEqual(teacher.portfolioVideos[1].linkProvider, 'baidu_pan');
  assert.strictEqual(teacher.portfolioVideos[1].code, 'x9k2');
});

test('新增云存储视频文件被拒绝', async () => {
  const { mod, store } = boot();
  const res = await mod.main({
    action: 'updateProfile',
    portfolioVideos: [{ id: 'v1', title: '旧上传', url: 'cloud://env.bucket/teacher-portfolio-videos/1.mp4' }]
  });
  assert.strictEqual(res.ok, false);
  assert.match(res.message, /腾讯会议|网盘/);
  assert.strictEqual(store.data.teachers[0].portfolioVideos.length, 0);
});

test('历史云存储条目原样保留，不被误删', async () => {
  const legacyUrl = 'cloud://env.bucket/teacher-portfolio-videos/old.mp4';
  const { mod, store } = boot({
    teachers: [{ _id: 't_real_01', userId: 'u_tch_real', name: '王老师', subjects: ['数学'], auditStatus: 'approved', portfolioImages: [], portfolioVideos: [{ id: 'old', title: '历史视频', url: legacyUrl, sortOrder: 0 }], dataOrigin: 'real', isDemo: false }]
  });
  const res = await mod.main({
    action: 'updateProfile',
    portfolioVideos: [{ id: 'old', title: '历史视频', url: legacyUrl }]
  });
  assert.strictEqual(res.ok, true);
  const teacher = store.data.teachers.find(row => row._id === 't_real_01');
  assert.strictEqual(teacher.portfolioVideos[0].url, legacyUrl);
  assert.strictEqual(teacher.portfolioVideos[0].linkProvider, 'legacy_cloud');
});

test('学员端序列化输出平台标签，不泄露内部字段', () => {
  const { sanitizeTeacher } = require('../cloudfunctions/student/teacherProfileSerializer');
  const serialized = sanitizeTeacher({
    _id: 't1', name: '王老师',
    portfolioVideos: [{ id: 'v1', title: '回放', url: 'https://pan.quark.cn/s/1234', sortOrder: 0 }],
    internalGrade: 'A+', teacherGiftQuota: 99
  });
  assert.strictEqual(serialized.portfolioVideos[0].linkLabel, '夸克网盘');
  assert.strictEqual(serialized.internalGrade, undefined);
  assert.strictEqual(serialized.teacherGiftQuota, undefined);
});

test('学员端首条视频带平台标签，供封面卡与服务列表显示', () => {
  const { sanitizeTeacher } = require('../cloudfunctions/student/teacherProfileSerializer');
  const serialized = sanitizeTeacher({
    _id: 't2', name: '李老师',
    portfolioVideos: [{ id: 'v1', title: '回放', url: 'https://meeting.tencent.com/dm/abc', sortOrder: 0 }]
  });
  assert.strictEqual(serialized.videoLabel, '腾讯会议回放');
  assert.strictEqual(serialized.portfolioVideos[0].linkProvider, 'tencent_meeting');
});

test('历史 cloud:// 视频在学员端标注为需复制链接', () => {
  const { sanitizeTeacher } = require('../cloudfunctions/student/teacherProfileSerializer');
  const serialized = sanitizeTeacher({ _id: 't3', name: '赵老师', videoUrl: 'cloud://env.bucket/old.mp4' });
  assert.strictEqual(serialized.portfolioVideos[0].linkProvider, 'legacy_cloud');
  assert.match(serialized.portfolioVideos[0].linkLabel, /复制链接/);
});

test('整段网盘分享文案可直接粘贴，自动抠链接与提取码', () => {
  const text = '链接: https://pan.baidu.com/s/1AbCdEf 提取码: x9k2 复制这段内容后打开百度网盘手机App';
  assert.strictEqual(links.normalizeExternalLink(text), 'https://pan.baidu.com/s/1AbCdEf');
  assert.strictEqual(links.extractShareCode(text), 'x9k2');
  assert.strictEqual(links.detectProvider(text).label, '百度网盘');
});

test('带 pwd 参数的网盘链接会写入提取码字段', async () => {
  const { mod, store } = boot();
  const res = await mod.main({
    action: 'updateProfile',
    portfolioVideos: [{ id: 'v1', title: '合集', url: '复制这段内容 https://pan.baidu.com/s/1xyz?pwd=q1w2 打开' }]
  });
  assert.strictEqual(res.ok, true);
  const teacher = store.data.teachers.find(row => row._id === 't_real_01');
  assert.strictEqual(teacher.portfolioVideos[0].url, 'https://pan.baidu.com/s/1xyz?pwd=q1w2');
  assert.strictEqual(teacher.portfolioVideos[0].code, 'q1w2');
  assert.strictEqual(teacher.portfolioVideos[0].linkProvider, 'baidu_pan');
});

test('已填作品集时，首条视频兼容字段为裸链接也不阻断保存', async () => {
  const { mod, store } = boot();
  const res = await mod.main({
    action: 'updateProfile',
    portfolioVideos: [{ id: 'v1', title: '回放', url: 'pan.baidu.com/s/1AbCd' }],
    videoUrl: 'pan.baidu.com/s/1AbCd',
    videoTitle: '回放'
  });
  assert.strictEqual(res.ok, true);
  const teacher = store.data.teachers.find(row => row._id === 't_real_01');
  assert.strictEqual(teacher.videoUrl, 'https://pan.baidu.com/s/1AbCd');
});


test('teacher profile no longer exposes video-file upload controls', () => {
  const fs = require('node:fs');
  const wxml = fs.readFileSync(path.resolve(__dirname, '../miniprogram/pages/teacher/profile/index.wxml'), 'utf8');
  const js = fs.readFileSync(path.resolve(__dirname, '../miniprogram/pages/teacher/profile/index.js'), 'utf8');
  assert.doesNotMatch(wxml, /<button[^>]*>\s*上传视频文件|onChoosePortfolioVideo/);
  assert.doesNotMatch(js, /onChoosePortfolioVideo|teacher-portfolio-videos/);
  assert.match(wxml, /外部分享链接/);
});


test('cloud media helper resolves uploaded image and cover file IDs for rendering without replacing stored IDs', async () => {
  const { resolveCloudMedia } = require('../miniprogram/utils/cloudMedia');
  const originalWx = global.wx;
  global.wx = { cloud: { async getTempFileURL({ fileList }) {
    assert.deepStrictEqual(fileList.sort(), ['cloud://env.bucket/cover.jpg', 'cloud://env.bucket/photo.jpg']);
    return { fileList: [
      { fileID: 'cloud://env.bucket/photo.jpg', tempFileURL: 'https://temp.example/photo.jpg' },
      { fileID: 'cloud://env.bucket/cover.jpg', tempFileURL: 'https://temp.example/cover.jpg' }
    ] };
  } } };
  try {
    const result = await resolveCloudMedia([
      { id: 'image-1', url: 'cloud://env.bucket/photo.jpg' },
      { id: 'video-1', coverUrl: 'cloud://env.bucket/cover.jpg' }
    ], ['url', 'coverUrl']);
    assert.strictEqual(result[0].url, 'cloud://env.bucket/photo.jpg');
    assert.strictEqual(result[0].displayUrl, 'https://temp.example/photo.jpg');
    assert.strictEqual(result[1].coverUrl, 'cloud://env.bucket/cover.jpg');
    assert.strictEqual(result[1].displayCoverUrl, 'https://temp.example/cover.jpg');
  } finally {
    global.wx = originalWx;
  }
});
