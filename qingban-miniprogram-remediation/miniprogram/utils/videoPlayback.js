function resolvePortfolioVideos(videos, tempUrlByFileId = {}) {
  return (Array.isArray(videos) ? videos : []).map(video => ({
    ...video,
    playUrl: '',
    playable: false,
    playbackMode: 'external'
  }));
}

module.exports = { resolvePortfolioVideos };
