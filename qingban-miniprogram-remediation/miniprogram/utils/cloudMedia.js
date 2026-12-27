'use strict';

async function resolveCloudMedia(items, fields = ['url']) {
  const rows = Array.isArray(items) ? items : [];
  const fileIds = [...new Set(rows.flatMap(item => fields
    .map(field => String((item && item[field]) || '').trim())
    .filter(value => value.startsWith('cloud://'))))];
  const urls = {};
  if (fileIds.length && typeof wx !== 'undefined' && wx.cloud && wx.cloud.getTempFileURL) {
    try {
      const result = await wx.cloud.getTempFileURL({ fileList: fileIds });
      (result.fileList || []).forEach(file => {
        if (file.fileID && file.tempFileURL) urls[file.fileID] = file.tempFileURL;
      });
    } catch (error) {
      console.warn('[cloud media] failed to resolve temporary URLs', error);
    }
  }
  return rows.map(item => {
    const next = { ...item };
    fields.forEach(field => {
      const value = String((item && item[field]) || '').trim();
      const displayField = 'display' + field.charAt(0).toUpperCase() + field.slice(1);
      next[displayField] = value.startsWith('cloud://') ? (urls[value] || '') : value;
    });
    return next;
  });
}

module.exports = { resolveCloudMedia };
