'use strict';

const BARE_HOST_RE = /^[a-z0-9.-]+\.[a-z]{2,}(\/|$)/i;

function extractFirstLink(text) {
  const value = String(text == null ? '' : text).trim();
  if (!value) return '';
  const withScheme = value.match(/https?:\/\/[^\s\u4e00-\u9fa5，,；;、"'）)]+/i);
  if (withScheme) return withScheme[0];
  const bare = value.match(/(?:^|[\s:：])((?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/[^\s\u4e00-\u9fa5，,；;、"'）)]*)?)/i);
  return bare ? bare[1] : '';
}

function extractShareCode(text) {
  const value = String(text == null ? '' : text);
  const pwd = value.match(/[?&]pwd=([A-Za-z0-9]{2,12})/i);
  if (pwd) return pwd[1];
  const label = value.match(/(?:提取码|访问码|密码)\s*[:：]?\s*([A-Za-z0-9]{2,12})/);
  return label ? label[1] : '';
}

function normalizeShareLink(input) {
  const raw = String(input == null ? '' : input).trim();
  if (!raw || raw.length > 800) return '';
  const extracted = extractFirstLink(raw);
  let candidate = extracted || raw;
  if (!/^https?:\/\//i.test(candidate) && BARE_HOST_RE.test(candidate)) candidate = 'https://' + candidate;
  return /^https?:\/\//i.test(candidate) ? candidate : '';
}

module.exports = { extractFirstLink, extractShareCode, normalizeShareLink };
