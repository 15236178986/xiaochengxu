const { detectProvider, isCloudFileId } = require('./linkProviders');

function cleanText(value, maxLength = 500) {
  return String(value == null ? '' : value).trim().slice(0, maxLength);
}

function cleanMediaUrl(value) {
  const url = cleanText(value, 600);
  return /^(cloud:\/\/|https?:\/\/)/i.test(url) ? url : '';
}

function orderedItems(items, limit, mapper) {
  if (!Array.isArray(items)) return [];
  return items.slice(0, limit)
    .map((item, index) => mapper(item, index))
    .filter(Boolean)
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

function sanitizeTeacher(t) {
  const images = orderedItems(t.portfolioImages, 12, (item, index) => {
    if (!item || !cleanMediaUrl(item.url)) return null;
    return {
      id: cleanText(item.id, 80) || `image_${index}`,
      url: cleanMediaUrl(item.url),
      title: cleanText(item.title, 80),
      sortOrder: Number.isFinite(Number(item.sortOrder)) ? Number(item.sortOrder) : index
    };
  });
  if (!images.length && cleanMediaUrl(t.photoUrl)) {
    images.push({ id: 'legacy-photo', url: cleanMediaUrl(t.photoUrl), title: '形象照', sortOrder: 0 });
  }

  const videos = orderedItems(t.portfolioVideos, 20, (item, index) => {
    if (!item || !cleanMediaUrl(item.url)) return null;
    const url = cleanMediaUrl(item.url);
    const provider = isCloudFileId(url)
      ? { key: 'legacy_cloud', label: '历史云存储（需复制链接）' }
      : detectProvider(url);
    return {
      id: cleanText(item.id, 80) || `video_${index}`,
      title: cleanText(item.title, 80) || `授课视频 ${index + 1}`,
      description: cleanText(item.description, 500),
      url,
      linkProvider: provider.key,
      linkLabel: provider.label,
      code: cleanText(item.code, 30),
      duration: cleanText(item.duration, 30),
      coverUrl: cleanMediaUrl(item.coverUrl),
      sortOrder: Number.isFinite(Number(item.sortOrder)) ? Number(item.sortOrder) : index
    };
  });
  if (!videos.length && cleanMediaUrl(t.videoUrl)) {
    const legacyUrl = cleanMediaUrl(t.videoUrl);
    const provider = isCloudFileId(legacyUrl)
      ? { key: 'legacy_cloud', label: '历史云存储（需复制链接）' }
      : detectProvider(legacyUrl);
    videos.push({
      id: 'legacy-video',
      title: cleanText(t.videoTitle, 80) || '原试讲视频',
      description: '',
      url: legacyUrl,
      linkProvider: provider.key,
      linkLabel: provider.label,
      code: cleanText(t.videoCode, 30),
      duration: cleanText(t.videoDuration, 30),
      coverUrl: cleanMediaUrl(t.videoCoverUrl),
      sortOrder: 0
    });
  }

  const firstImage = images[0] || {};
  const firstVideo = videos[0] || {};
  return {
    _id: t._id,
    name: t.name,
    avatarInitial: t.avatarInitial || (t.name ? t.name.slice(0, 1) : '师'),
    themeColor: t.themeColor || '#0F766E',
    schoolTag: t.schoolTag || '',
    gradeYear: t.gradeYear || '',
    education: cleanText(t.education, 80),
    degree: cleanText(t.degree, 80),
    teachingExperience: cleanText(t.teachingExperience, 1200),
    teachingStyle: cleanText(t.teachingStyle, 800) || cleanText(t.bio, 800),
    specialties: orderedItems(t.specialties, 20, (item, index) => ({ value: cleanText(item, 40), sortOrder: index })).filter(item => item.value).map(item => item.value),
    subjects: t.subjects || [],
    grades: t.grades || [],
    mode: t.mode || '线上腾讯会议',
    tagline: t.tagline || '',
    bio: t.bio || '',
    availableSlots: t.availableSlots || [],
    highlights: t.highlights || [],
    portfolioImages: images,
    portfolioVideos: videos,
    photoUrl: firstImage.url || '',
    videoTitle: firstVideo.title || '',
    videoUrl: firstVideo.url || '',
    videoLabel: firstVideo.linkLabel || '',
    videoCode: firstVideo.code || '',
    videoDuration: firstVideo.duration || '',
    videoCoverUrl: firstVideo.coverUrl || ''
  };
}

module.exports = { sanitizeTeacher, cleanMediaUrl };
