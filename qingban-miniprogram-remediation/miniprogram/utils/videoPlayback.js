function resolvePortfolioVideos(videos, tempUrlByFileId = {}) {
  return (Array.isArray(videos) ? videos : []).map(video => {
    const sourceUrl = String((video && video.url) || '').trim();
    const isCloudFile = sourceUrl.startsWith('cloud://');
    const playUrl = isCloudFile
      ? String(tempUrlByFileId[sourceUrl] || '').trim()
      : (/^https:\/\//i.test(sourceUrl) && /\.(mp4|m3u8|mov|m4v|webm)(?:[?#].*)?$/i.test(sourceUrl) ? sourceUrl : '');
    const playable = Boolean(playUrl && /^https:\/\//i.test(playUrl));
    return {
      ...video,
      playUrl: playable ? playUrl : '',
      playable,
      playbackMode: playable ? 'inline' : 'external'
    };
  });
}

function getPortfolioVideos(teacher) {
  const profile = teacher || {};
  if (Array.isArray(profile.portfolioVideos) && profile.portfolioVideos.length) {
    return profile.portfolioVideos;
  }
  const legacyUrl = String(profile.videoUrl || '').trim();
  if (!legacyUrl) return [];
  return [{
    id: 'legacy-video',
    title: String(profile.videoTitle || '').trim() || '原试讲视频',
    description: '',
    url: legacyUrl,
    code: String(profile.videoCode || '').trim(),
    duration: String(profile.videoDuration || '').trim(),
    coverUrl: String(profile.videoCoverUrl || '').trim(),
    sortOrder: 0
  }];
}

module.exports = { resolvePortfolioVideos, getPortfolioVideos };
