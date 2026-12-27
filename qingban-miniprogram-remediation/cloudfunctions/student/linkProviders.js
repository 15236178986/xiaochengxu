'use strict';

const PROVIDERS = [
  { key: 'tencent_meeting', label: '腾讯会议回放', hosts: ['meeting.tencent.com', 'meeting.tencent.com.cn'] },
  { key: 'baidu_pan', label: '百度网盘', hosts: ['pan.baidu.com', 'eyun.baidu.com'] },
  { key: 'aliyun_pan', label: '阿里云盘', hosts: ['aliyundrive.com', 'alipan.com', 'www.aliyundrive.com'] },
  { key: 'quark_pan', label: '夸克网盘', hosts: ['pan.quark.cn'] },
  { key: 'weiyun', label: '腾讯微云', hosts: ['share.weiyun.com'] },
  { key: 'tianyi_pan', label: '天翼云盘', hosts: ['cloud.189.cn'] },
  { key: 'lanzou', label: '蓝奏云', hosts: ['lanzou.com', 'lanzoui.com', 'lanzoux.com', 'lanzouw.com'] },
  { key: 'pan_115', label: '115 网盘', hosts: ['115.com', '115cdn.com'] },
  { key: 'bilibili', label: '哔哩哔哩', hosts: ['bilibili.com', 'b23.tv'] },
  { key: 'wechat_channel', label: '微信视频号', hosts: ['channels.weixin.qq.com', 'weixin.qq.com'] }
];

const BARE_HOST_RE = /^[a-z0-9.-]+\.[a-z]{2,}(\/|$)/i;

function extractFirstLink(text) {
  const s = String(text == null ? '' : text).trim();
  if (!s) return '';
  const withScheme = s.match(/https?:\/\/[^\s\u4e00-\u9fa5，,；;、"'）)]+/i);
  if (withScheme) return withScheme[0];
  const bare = s.match(/(?:^|[\s:：])((?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/[^\s\u4e00-\u9fa5，,；;、"'）)]*)?)/i);
  return bare ? bare[1] : '';
}

function extractShareCode(text) {
  const s = String(text == null ? '' : text);
  const pwd = s.match(/[?&]pwd=([A-Za-z0-9]{2,12})/i);
  if (pwd) return pwd[1];
  const label = s.match(/(?:提取码|访问码|密码)\s*[:：]?\s*([A-Za-z0-9]{2,12})/);
  return label ? label[1] : '';
}

function normalizeExternalLink(input) {
  const raw = String(input == null ? '' : input).trim();
  if (!raw || raw.length > 800) return '';
  const extracted = extractFirstLink(raw);
  let candidate = extracted || raw;
  if (!/^https?:\/\//i.test(candidate) && BARE_HOST_RE.test(candidate)) candidate = 'https://' + candidate;
  if (!/^https?:\/\//i.test(candidate)) return '';
  try {
    const parsed = new URL(candidate);
    if (!parsed.hostname) return '';
  } catch (error) {
    return '';
  }
  return candidate;
}

function detectProvider(input) {
  const url = normalizeExternalLink(input);
  if (!url) return { key: 'other', label: '外部链接' };
  let hostname = '';
  try {
    hostname = new URL(url).hostname.toLowerCase();
  } catch (error) {
    hostname = '';
  }
  const matched = PROVIDERS.find(provider => provider.hosts.some(host => hostname === host || hostname.endsWith('.' + host)));
  return matched ? { key: matched.key, label: matched.label } : { key: 'other', label: '外部链接' };
}

function isCloudFileId(input) {
  return /^cloud:\/\//i.test(String(input || '').trim());
}

module.exports = { PROVIDERS, normalizeExternalLink, extractFirstLink, extractShareCode, detectProvider, isCloudFileId };
