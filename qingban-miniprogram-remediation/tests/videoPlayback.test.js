const test = require('node:test');
const assert = require('node:assert/strict');
const { resolvePortfolioVideos, getPortfolioVideos } = require('../miniprogram/utils/videoPlayback');

test('cloud-stored videos resolve to playable temporary URLs', () => {
  const videos = resolvePortfolioVideos([
    { id: 'cloud-video', url: 'cloud://env/video.mp4', title: '云存储视频' }
  ], { 'cloud://env/video.mp4': 'https://temporary.example/video.mp4' });

  assert.equal(videos[0].playable, true);
  assert.equal(videos[0].playbackMode, 'inline');
  assert.equal(videos[0].playUrl, 'https://temporary.example/video.mp4');
});

test('direct MP4 and HLS URLs are playable in the in-app player', () => {
  const videos = resolvePortfolioVideos([
    { id: 'mp4', url: 'https://cdn.example/lesson.mp4?token=abc' },
    { id: 'hls', url: 'https://cdn.example/lesson.m3u8' }
  ]);

  assert.deepEqual(videos.map(video => video.playable), [true, true]);
  assert.deepEqual(videos.map(video => video.playUrl), [
    'https://cdn.example/lesson.mp4?token=abc',
    'https://cdn.example/lesson.m3u8'
  ]);
});

test('third-party platform pages remain external instead of being passed to video src', () => {
  const videos = resolvePortfolioVideos([
    { id: 'bili', url: 'https://www.bilibili.com/video/BV123456' },
    { id: 'drive', url: 'https://pan.baidu.com/s/abcdef' }
  ]);

  assert.deepEqual(videos.map(video => video.playable), [false, false]);
  assert.deepEqual(videos.map(video => video.playbackMode), ['external', 'external']);
  assert.deepEqual(videos.map(video => video.playUrl), ['', '']);
});

test('a cloud video without a temporary URL fails closed to external-link fallback', () => {
  const videos = resolvePortfolioVideos([
    { id: 'missing', url: 'cloud://env/missing.mp4' }
  ]);

  assert.equal(videos[0].playable, false);
  assert.equal(videos[0].playUrl, '');
});

test('legacy backend single-video fields are adapted into a one-item portfolio', () => {
  const videos = getPortfolioVideos({
    videoUrl: 'https://cdn.example/legacy.mp4',
    videoTitle: '旧版试讲',
    videoCode: 'OLD7',
    videoDuration: '9分钟',
    videoCoverUrl: 'https://cdn.example/legacy-cover.jpg'
  });

  assert.equal(videos.length, 1);
  assert.equal(videos[0].id, 'legacy-video');
  assert.equal(videos[0].title, '旧版试讲');
  assert.equal(videos[0].url, 'https://cdn.example/legacy.mp4');
  assert.equal(videos[0].code, 'OLD7');
  assert.equal(videos[0].coverUrl, 'https://cdn.example/legacy-cover.jpg');
});

test('new multi-video portfolio takes precedence over legacy single-video fields', () => {
  const videos = getPortfolioVideos({
    videoUrl: 'https://cdn.example/legacy.mp4',
    portfolioVideos: [
      { id: 'new-1', url: 'https://cdn.example/new-1.mp4' },
      { id: 'new-2', url: 'https://cdn.example/new-2.mp4' }
    ]
  });

  assert.deepEqual(videos.map(video => video.id), ['new-1', 'new-2']);
});


test('video playback resolver preserves server-provided platform labels', () => {
  const videos = resolvePortfolioVideos([
    { id: 'meeting', url: 'https://meeting.tencent.com/meeting/abc', linkLabel: '腾讯会议回放' }
  ]);
  assert.equal(videos[0].linkLabel, '腾讯会议回放');
});
