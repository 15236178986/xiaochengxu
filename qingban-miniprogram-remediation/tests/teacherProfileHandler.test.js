const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

function loadTeacherHandler(db, openid) {
  const originalLoad = Module._load;
  const cloud = {
    DYNAMIC_CURRENT_ENV: 'test-env',
    init() {},
    database() { return db; },
    getWXContext() { return { OPENID: openid }; }
  };
  Module._load = function(request, parent, isMain) {
    if (request === 'wx-server-sdk') return cloud;
    return originalLoad.call(this, request, parent, isMain);
  };
  try {
    const modulePath = require.resolve('../cloudfunctions/teacher/index');
    delete require.cache[modulePath];
    return require(modulePath);
  } finally {
    Module._load = originalLoad;
  }
}

function createDb() {
  const user = {
    _id: 'user-teacher-1',
    _openid: 'teacher-openid',
    role: 'teacher',
    teacherId: 'teacher-1',
    isDemo: false,
    dataOrigin: 'real'
  };
  const teacher = {
    _id: 'teacher-1',
    userId: 'user-teacher-1',
    name: '教师甲',
    schoolTag: '原学校',
    subjects: ['数学'],
    grades: ['初中'],
    auditStatus: 'approved',
    teacherGiftQuota: 3,
    internalGrade: 'A',
    internalScore: 95
  };
  const updates = [];
  const db = {
    command: {},
    collection(name) {
      if (name === 'users') {
        return {
          where(criteria) {
            return {
              limit() {
                return {
                  async get() {
                    return { data: user._openid === criteria._openid ? [user] : [] };
                  }
                };
              }
            };
          }
        };
      }
      if (name === 'teachers') {
        return {
          doc(id) {
            return {
              async get() { return { data: id === teacher._id ? teacher : null }; },
              async update({ data }) {
                updates.push(data);
                Object.assign(teacher, data);
                return { stats: { updated: 1 } };
              }
            };
          }
        };
      }
      throw new Error('unexpected collection: ' + name);
    }
  };
  return { db, teacher, updates };
}

test('teacher updateProfile persists multi-image and multi-video public fields without internal fields', async () => {
  const fixture = createDb();
  const handler = loadTeacherHandler(fixture.db, 'teacher-openid');
  const result = await handler.main({
    action: 'updateProfile',
    schoolTag: '新学校',
    education: '硕士研究生',
    degree: '教育学硕士',
    teachingExperience: '五年中小学数学教学经验',
    specialties: ['初中数学', '函数专题'],
    portfolioImages: [
      { id: 'img-1', url: 'cloud://env/image-1', title: '课堂照片', sortOrder: 0 },
      { id: 'img-2', url: 'https://cdn.example/image-2.jpg', title: '板书', sortOrder: 1 }
    ],
    portfolioVideos: [
      { id: 'video-1', url: '会议回放链接：meeting.tencent.com/meeting/abc123 提取码：A1B2', title: '第一课', description: '讲解一', sortOrder: 0 },
      { id: 'video-2', url: 'pan.baidu.com/s/xyz789 提取码：B2C3', title: '第二课', description: '讲解二', sortOrder: 1 }
    ],
    internalGrade: 'S',
    internalScore: 100,
    teacherGiftQuota: 999,
    auditStatus: 'rejected'
  });

  assert.equal(result.ok, true, result.message);
  assert.equal(fixture.updates.length, 1);
  const saved = fixture.updates[0];
  assert.equal(saved.education, '硕士研究生');
  assert.equal(saved.degree, '教育学硕士');
  assert.equal(saved.teachingExperience, '五年中小学数学教学经验');
  assert.deepEqual(saved.specialties, ['初中数学', '函数专题']);
  assert.equal(saved.portfolioImages.length, 2);
  assert.equal(saved.portfolioVideos.length, 2);
  assert.equal(saved.photoUrl, 'cloud://env/image-1');
  assert.equal(saved.videoUrl, 'https://meeting.tencent.com/meeting/abc123');
  assert.equal(saved.videoCode, 'A1B2');
  assert.equal(saved.portfolioVideos[0].linkProvider, 'tencent_meeting');
  assert.equal(saved.portfolioVideos[0].linkLabel, '腾讯会议回放');
  assert.equal(saved.portfolioVideos[1].url, 'https://pan.baidu.com/s/xyz789');
  assert.equal(saved.portfolioVideos[1].code, 'B2C3');
  assert.equal(saved.portfolioVideos[1].linkLabel, '百度网盘');
  assert.equal('internalGrade' in saved, false);
  assert.equal('internalScore' in saved, false);
  assert.equal('teacherGiftQuota' in saved, false);
  assert.equal('auditStatus' in saved, false);
});

test('teacher updateProfile rejects invalid portfolio URLs without writing', async () => {
  const fixture = createDb();
  const handler = loadTeacherHandler(fixture.db, 'teacher-openid');
  const result = await handler.main({
    action: 'updateProfile',
    portfolioVideos: [{ id: 'bad', url: 'javascript:alert(1)' }]
  });

  assert.equal(result.ok, false);
  assert.match(result.message, /地址无效|外部分享链接/);
  assert.equal(fixture.updates.length, 0);
});


test('teacher updateProfile rejects new cloud video file uploads but preserves existing legacy cloud videos', async () => {
  const fixture = createDb();
  const handler = loadTeacherHandler(fixture.db, 'teacher-openid');
  const rejected = await handler.main({
    action: 'updateProfile',
    portfolioVideos: [{ id: 'new-file', url: 'cloud://env/new-video.mp4', title: '不允许的新视频文件' }]
  });
  assert.equal(rejected.ok, false);
  assert.match(rejected.message, /视频文件|外部分享链接/);
  assert.equal(fixture.updates.length, 0);

  fixture.teacher.portfolioVideos = [{
    id: 'legacy-video', url: 'cloud://env/legacy-video.mp4', title: '历史视频',
    description: '', code: '', duration: '', coverUrl: '', sortOrder: 0
  }];
  const preserved = await handler.main({
    action: 'updateProfile',
    portfolioVideos: [{
      id: 'legacy-video', url: 'cloud://env/legacy-video.mp4', title: '历史视频',
      description: '', code: '', duration: '', coverUrl: '', sortOrder: 0
    }]
  });
  assert.equal(preserved.ok, true, preserved.message);
  assert.equal(fixture.teacher.portfolioVideos[0].url, 'cloud://env/legacy-video.mp4');
});
