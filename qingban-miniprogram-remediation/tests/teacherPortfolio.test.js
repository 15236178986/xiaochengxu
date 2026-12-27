const test = require('node:test');
const assert = require('node:assert/strict');
const { sanitizeTeacher } = require('../cloudfunctions/student/teacherProfileSerializer');

test('public teacher serializer returns ordered multi-image and multi-video portfolios only', () => {
  const teacher = sanitizeTeacher({
    _id: 'teacher-real', name: '教师甲', internalGrade: 'A', internalScore: 99,
    teacherGiftQuota: 12, auditStatus: 'approved',
    portfolioImages: [
      { id: 'i2', url: 'https://cdn.example.com/2.jpg', title: '课堂照片2', sortOrder: 2 },
      { id: 'i1', url: 'cloud://env/image1', title: '课堂照片1', sortOrder: 1 },
      { id: 'bad', url: 'javascript:alert(1)', title: '无效图片', sortOrder: 0 }
    ],
    portfolioVideos: [
      { id: 'v2', title: '第二课', description: '讲解', url: 'https://video.example.com/2', code: 'B2', duration: '12分钟', coverUrl: '', sortOrder: 2 },
      { id: 'v1', title: '第一课', description: '', url: 'cloud://env/video1', code: '', duration: '', coverUrl: 'https://cdn.example.com/cover.jpg', sortOrder: 1 },
      { id: 'bad', title: '无效视频', url: 'file:///private/video.mp4', sortOrder: 0 }
    ]
  });

  assert.deepEqual(teacher.portfolioImages.map(x => x.id), ['i1', 'i2']);
  assert.deepEqual(teacher.portfolioVideos.map(x => x.id), ['v1', 'v2']);
  assert.equal(teacher.videoUrl, 'cloud://env/video1');
  assert.equal(teacher.videoTitle, '第一课');
  assert.equal(teacher.portfolioVideos[0].linkLabel, '历史云存储');
  assert.equal(teacher.videoLabel, '历史云存储');
  assert.equal(teacher.portfolioVideos[1].linkLabel, '外部链接');
  assert.equal('internalGrade' in teacher, false);
  assert.equal('internalScore' in teacher, false);
  assert.equal('teacherGiftQuota' in teacher, false);
  assert.equal('auditStatus' in teacher, false);
});

test('public teacher serializer keeps legacy single photo and video visible', () => {
  const teacher = sanitizeTeacher({
    _id: 'teacher-legacy', name: '旧档案老师', photoUrl: 'https://cdn.example.com/old.jpg',
    videoUrl: 'https://video.example.com/old', videoTitle: '旧试讲', videoCode: 'OLD', videoDuration: '8分钟'
  });
  assert.equal(teacher.portfolioImages.length, 1);
  assert.equal(teacher.portfolioImages[0].url, teacher.photoUrl);
  assert.equal(teacher.portfolioVideos.length, 1);
  assert.equal(teacher.portfolioVideos[0].url, teacher.videoUrl);
  assert.equal(teacher.portfolioVideos[0].code, 'OLD');
  assert.equal(teacher.portfolioVideos[0].linkLabel, '外部链接');
  assert.equal(teacher.videoLabel, '外部链接');
});


test('public teacher serializer returns backend-detected provider labels for every external video', () => {
  const teacher = sanitizeTeacher({
    _id: 'teacher-links',
    name: '教师乙',
    portfolioVideos: [
      { id: 'meeting', url: 'https://meeting.tencent.com/meeting/abc', sortOrder: 0 },
      { id: 'baidu', url: 'https://pan.baidu.com/s/xyz', sortOrder: 1 }
    ]
  });
  assert.equal(teacher.portfolioVideos[0].linkLabel, '腾讯会议回放');
  assert.equal(teacher.portfolioVideos[1].linkLabel, '百度网盘');
  assert.equal(teacher.videoLabel, '腾讯会议回放');
});
