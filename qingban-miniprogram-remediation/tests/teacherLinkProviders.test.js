const test = require('node:test');
const shareLink = require('../miniprogram/utils/shareLink');
const assert = require('node:assert/strict');
const {
  normalizeExternalLink,
  extractFirstLink,
  extractShareCode,
  detectProvider,
  isCloudFileId
} = require('../cloudfunctions/teacher/linkProviders');

test('normalizes bare Tencent meeting and cloud-drive hosts', () => {
  assert.equal(normalizeExternalLink('meeting.tencent.com/meeting/abc'), 'https://meeting.tencent.com/meeting/abc');
  assert.equal(normalizeExternalLink('pan.baidu.com/s/xyz'), 'https://pan.baidu.com/s/xyz');
});

test('extracts URL and share code from pasted share text', () => {
  const text = '会议回放链接：meeting.tencent.com/meeting/abc 提取码：Q7K9';
  assert.equal(extractFirstLink(text), 'meeting.tencent.com/meeting/abc');
  assert.equal(normalizeExternalLink(text), 'https://meeting.tencent.com/meeting/abc');
  assert.equal(extractShareCode(text), 'Q7K9');
});

test('detects provider labels on the backend and uses a neutral label for unknown domains', () => {
  assert.deepEqual(detectProvider('https://meeting.tencent.com/meeting/abc'), { key: 'tencent_meeting', label: '腾讯会议回放' });
  assert.deepEqual(detectProvider('https://pan.baidu.com/s/xyz'), { key: 'baidu_pan', label: '百度网盘' });
  assert.deepEqual(detectProvider('https://example.org/video'), { key: 'other', label: '外部链接' });
});

test('does not treat cloud file IDs as external share links', () => {
  assert.equal(isCloudFileId('cloud://env/file.mp4'), true);
  assert.equal(normalizeExternalLink('cloud://env/file.mp4'), '');
  assert.equal(normalizeExternalLink('javascript:alert(1)'), '');
});


test('mini program parser accepts bare hosts and extracts share codes from pasted text', () => {
  const text = '回放地址：meeting.tencent.com/meeting/abc 提取码：T9X2';
  assert.equal(shareLink.normalizeShareLink(text), 'https://meeting.tencent.com/meeting/abc');
  assert.equal(shareLink.extractShareCode(text), 'T9X2');
});
