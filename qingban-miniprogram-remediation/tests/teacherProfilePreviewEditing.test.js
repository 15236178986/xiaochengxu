const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('admin teacher preview shows read-only profile and hides all editing controls', () => {
  const js = read('miniprogram/pages/teacher/profile/index.js');
  const wxml = read('miniprogram/pages/teacher/profile/index.wxml');
  assert.match(js, /canEditProfile:!adminPreview/);
  assert.doesNotMatch(js, /previewProfileEdit/);
  assert.match(wxml, /wx:if="\\{\\{isRealAdmin && !canEditProfile\\}\\}"/);
  assert.match(wxml, /教师档案（只读预览）/);
  assert.doesNotMatch(wxml, /管理员预览编辑模式/);
  assert.doesNotMatch(wxml, /wx:if="\\{\\{isRealAdmin && canEditProfile\\}\\}"/);
});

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
    const p = require.resolve('../cloudfunctions/teacher/index');
    delete require.cache[p];
    return require(p);
  } finally {
    Module._load = originalLoad;
  }
}

function createProfileDb(currentUser) {
  const owner = { _id: 'teacher-user-1', role: 'teacher', teacherId: 'teacher-1', isDemo: false, dataOrigin: 'real' };
  const teacher = {
    _id: 'teacher-1', userId: 'teacher-user-1', name: '教师甲', education: '本科', subjects: ['数学'],
    isDemo: false, dataOrigin: 'real', internalGrade: 'A', internalScore: 90,
    teacherGiftQuota: 2, auditStatus: 'approved'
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
                    return { data: criteria._openid === currentUser._openid ? [currentUser] : [] };
                  }
                };
              }
            };
          },
          doc(id) {
            return { async get() { return { data: id === owner._id ? owner : null }; } };
          }
        };
      }
      if (name === 'teachers') {
        return {
          doc(id) {
            return {
              async get() { return { data: id === teacher._id ? teacher : null }; },
              async update({ data }) { updates.push(data); Object.assign(teacher, data); return { stats: { updated: 1 } }; }
            };
          }
        };
      }
      throw new Error('unexpected collection ' + name);
    }
  };
  return { db, teacher, updates };
}

test('admin cannot update teacher profile even when legacy preview edit flag is supplied', async () => {
  const admin = { _id: 'admin-1', _openid: 'admin-openid', role: 'admin', isDemo: false, dataOrigin: 'real' };
  const fixture = createProfileDb(admin);
  const handler = loadTeacherHandler(fixture.db, admin._openid);
  const result = await handler.main({
    action: 'updateProfile', previewTeacherId: 'teacher-1', previewProfileEdit: true,
    education: '不应写入', portfolioVideos: [{ id: 'v1', title: '不应写入', url: 'https://meeting.tencent.com/dm/example' }]
  });
  assert.equal(result.ok, false);
  assert.match(result.message, /仅支持查看/);
  assert.equal(fixture.updates.length, 0);
  assert.equal(fixture.teacher.education, '本科');
});

test('real teacher can still update their own public profile', async () => {
  const teacherUser = { _id: 'teacher-user-1', _openid: 'teacher-openid', role: 'teacher', teacherId: 'teacher-1', isDemo: false, dataOrigin: 'real' };
  const fixture = createProfileDb(teacherUser);
  const handler = loadTeacherHandler(fixture.db, teacherUser._openid);
  const result = await handler.main({ action: 'updateProfile', education: '硕士研究生' });
  assert.equal(result.ok, true, result.message);
  assert.equal(fixture.updates.length, 1);
  assert.equal(fixture.updates[0].education, '硕士研究生');
  assert.equal(fixture.updates[0].profileEditHistory, undefined);
});
