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
  return [];
}

module.exports = { resolvePortfolioVideos, getPortfolioVideos };
