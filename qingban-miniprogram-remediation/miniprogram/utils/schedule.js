const CHINA_UTC_OFFSET_MS = 8 * 60 * 60 * 1000;

function getDefaultScheduledAt(now = new Date()) {
  const chinaTime = new Date(now.getTime() + CHINA_UTC_OFFSET_MS);
  chinaTime.setUTCDate(chinaTime.getUTCDate() + 1);
  chinaTime.setUTCHours(19, 0, 0, 0);
  return new Date(chinaTime.getTime() - CHINA_UTC_OFFSET_MS).toISOString();
}

module.exports = { getDefaultScheduledAt };
