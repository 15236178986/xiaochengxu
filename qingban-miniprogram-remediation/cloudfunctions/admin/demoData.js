const NAMES = ['users', 'teachers', 'packages', 'bookings', 'invite_codes', 'teacher_internal', 'lesson_log_versions'];
const demoMark = require('./demoMark');

function isDemo(row) {
  if (!row || row.isDemo === false || row.dataOrigin === 'real') return false;
  return row.isDemo === true || row.isExample === true || row.isTest === true || row.dataOrigin === 'demo';
}

function applySeedMarks(name, rows = []) {
  const seedIds = new Set((demoMark.DEMO_SEED_IDS && demoMark.DEMO_SEED_IDS[name]) || []);
  return (Array.isArray(rows) ? rows : []).map(row => {
    if (row && seedIds.has(row._id) && demoMark.isDemoRecord(row) && !isDemo(row)) {
      return Object.assign({}, row, { isDemo: true, dataOrigin: 'demo' });
    }
    return row;
  });
}

function isDemoRow(name, row) {
  const seedIds = new Set((demoMark.DEMO_SEED_IDS && demoMark.DEMO_SEED_IDS[name]) || []);
  return Boolean(row && (isDemo(row) || (seedIds.has(row._id) && demoMark.isDemoRecord(row))));
}

function normalizeScope(scope) {
  return scope === 'demo' || scope === 'all' ? scope : 'real';
}

function computeDemoSets(input = {}) {
  const users = applySeedMarks('users', input.users || []);
  const teachers = applySeedMarks('teachers', input.teachers || []);
  const packages = applySeedMarks('packages', input.packages || []);
  const bookings = applySeedMarks('bookings', input.bookings || []);
  const codes = applySeedMarks('invite_codes', input.codes || []);
  const internals = applySeedMarks('teacher_internal', input.internals || []);
  const demoUsers = users.filter(isDemo);
  const demoUserIds = new Set(demoUsers.map(row => row._id));
  const demoOpenids = new Set(demoUsers.map(row => row._openid).filter(Boolean));
  const adminTeacherIds = new Set(users.filter(row => row.role === 'admin').map(row => row.teacherId).filter(Boolean));
  const demoTeachers = teachers.filter(row => isDemo(row) || demoUserIds.has(row.userId));
  const demoTeacherIds = new Set(demoTeachers.map(row => row._id));
  const demoPackages = packages.filter(row => isDemo(row) || demoUserIds.has(row.studentId) || demoTeacherIds.has(row.teacherId));
  const demoPackageIds = new Set(demoPackages.map(row => row._id));
  const demoBookings = bookings.filter(row => isDemo(row) || demoUserIds.has(row.studentId) || demoTeacherIds.has(row.teacherId) || demoPackageIds.has(row.packageId));
  const demoCodes = codes.filter(row => isDemo(row) || demoOpenids.has(row.usedByOpenid));
  const demoInternals = internals.filter(row => isDemo(row) || demoTeacherIds.has(row.teacherId));
  return {
    demo: { users: demoUsers, teachers: demoTeachers, packages: demoPackages, bookings: demoBookings, codes: demoCodes, internals: demoInternals },
    real: {
      users: users.filter(row => !isDemo(row)),
      teachers: teachers.filter(row => !isDemo(row) && !adminTeacherIds.has(row._id)),
      packages: packages.filter(row => !demoPackages.includes(row) && !adminTeacherIds.has(row.teacherId)),
      bookings: bookings.filter(row => !demoBookings.includes(row) && !adminTeacherIds.has(row.teacherId)),
      codes: codes.filter(row => !demoCodes.includes(row)),
      internals: internals.filter(row => !demoInternals.includes(row) && !adminTeacherIds.has(row.teacherId))
    },
    all: { users, teachers, packages, bookings, codes, internals }
  };
}

function filterOperationalData(input = {}) {
  return computeDemoSets(input).real;
}

function filterDemoData(input = {}) {
  return computeDemoSets(input).demo;
}

function scopedOperationalData(input = {}, scope) {
  return computeDemoSets(input)[normalizeScope(scope)];
}

async function all(db, name) {
  const rows = [];
  let offset = 0;
  while (true) {
    const result = await db.collection(name).skip(offset).limit(100).get();
    if (!result || !Array.isArray(result.data)) {
      throw new Error(`读取示例数据失败：${name} 返回了无效结果`);
    }
    const batch = result.data;
    rows.push(...batch);
    if (batch.length < 100) break;
    offset += batch.length;
  }
  return rows;
}

async function list(db) {
  const result = {};
  for (const name of NAMES) {
    const rows = applySeedMarks(name, await all(db, name));
    result[name] = rows.filter(isDemo).map(row => ({
      _id: row._id,
      name: row.name || row.studentName || row.teacherName || row.code || row.subject || row._id,
      role: row.role || '',
      status: row.status || ''
    }));
  }
  return {
    ok: true,
    items: result,
    summary: Object.fromEntries(Object.entries(result).map(([key, rows]) => [key, rows.length]))
  };
}

async function inspectForDeletion(db, openid) {
  const data = {};
  for (const name of NAMES) data[name] = applySeedMarks(name, await all(db, name));
  const demos = {};
  for (const name of NAMES) demos[name] = data[name].filter(isDemo);

  const ids = name => new Set(demos[name].map(row => row._id));
  const userIds = ids('users');
  const teacherIds = ids('teachers');
  const packageIds = ids('packages');
  const bookingIds = ids('bookings');
  const adminUsers = data.users.filter(row => row.role === 'admin');
  const adminUserIds = new Set(adminUsers.map(row => row._id));
  const protectedAdminTeacherIds = new Set(adminUsers.map(row => row.teacherId).filter(Boolean));
  const userOpenids = new Set(demos.users.map(row => row._openid).filter(Boolean));
  const blockers = [];

  for (const item of demos.users) {
    if (item.role === 'admin') {
      blockers.push(`管理员账号 ${item._id} 被标记为示例数据，拒绝自动清理`);
    }
  }

  for (const item of data.teachers) {
    if (protectedAdminTeacherIds.has(item._id) && isDemo(item)) {
      blockers.push(`管理员关联教师档案 ${item._id} 被标记为示例数据，拒绝自动清理`);
    }
    if (userIds.has(item.userId) && !isDemo(item)) {
      blockers.push(`真实教师档案 ${item._id} 关联示例账号`);
    }
    if (isDemo(item) && item.userId && !userIds.has(item.userId)) {
      blockers.push(`示例教师档案 ${item._id} 关联非示例账号`);
    }
  }

  for (const item of data.packages) {
    const linked = userIds.has(item.studentId) || teacherIds.has(item.teacherId) || protectedAdminTeacherIds.has(item.teacherId);
    if (linked && !isDemo(item)) blockers.push(`真实课时包 ${item._id} 关联示例账号`);
    if (isDemo(item) && ((item.studentId && !userIds.has(item.studentId)) || (item.teacherId && !teacherIds.has(item.teacherId)))) {
      blockers.push(`示例课时包 ${item._id} 关联非示例账号`);
    }
  }
  for (const item of data.bookings) {
    const linked = userIds.has(item.studentId) || teacherIds.has(item.teacherId) || protectedAdminTeacherIds.has(item.teacherId) || packageIds.has(item.packageId);
    if (linked && !isDemo(item)) blockers.push(`真实课程 ${item._id} 关联示例数据`);
    if (isDemo(item) && ((item.studentId && !userIds.has(item.studentId)) || (item.teacherId && !teacherIds.has(item.teacherId)) || (item.packageId && !packageIds.has(item.packageId)))) {
      blockers.push(`示例课程 ${item._id} 关联非示例数据`);
    }
  }
  for (const item of data.invite_codes) {
    if (userOpenids.has(item.usedByOpenid) && !isDemo(item)) {
      blockers.push(`真实邀请码 ${item._id} 已被示例账号使用`);
    }
    if (isDemo(item) && item.usedByOpenid && !userOpenids.has(item.usedByOpenid)) {
      blockers.push(`示例邀请码 ${item._id} 已被非示例账号或未知账号使用`);
    }
  }
  for (const item of data.teacher_internal) {
    if ((teacherIds.has(item.teacherId) || protectedAdminTeacherIds.has(item.teacherId)) && !isDemo(item)) {
      blockers.push(`教师内部档案 ${item._id} 未标记为示例`);
    }
    if (isDemo(item) && item.teacherId && (!teacherIds.has(item.teacherId) || protectedAdminTeacherIds.has(item.teacherId))) {
      blockers.push(`示例教师内部档案 ${item._id} 关联非示例教师或未知教师`);
    }
  }

  const versionRows = data.lesson_log_versions.filter(row => bookingIds.has(row.bookingId));
  for (const item of versionRows) {
    if (!isDemo(item)) {
      blockers.push(item.isDemo === false || item.dataOrigin === 'real'
        ? `真实回执版本 ${item._id} 关联示例课程，拒绝删除`
        : `回执版本 ${item._id} 未明确标记为示例，拒绝删除`);
    }
  }
  const internalRows = data.teacher_internal.filter(row => teacherIds.has(row.teacherId));
  const planned = {
    users: demos.users.filter(row => row.role !== 'admin' && row._openid !== openid),
    teachers: demos.teachers.filter(row => !protectedAdminTeacherIds.has(row._id)),
    packages: demos.packages,
    bookings: demos.bookings,
    invite_codes: demos.invite_codes,
    teacher_internal: internalRows,
    lesson_log_versions: versionRows
  };
  const summary = Object.fromEntries(NAMES.map(name => [name, planned[name].length]));
  return { data, demos, bookingIds, blockers: [...new Set(blockers)].slice(0, 30), planned, summary };
}

async function previewDelete(db, openid) {
  const inspection = await inspectForDeletion(db, openid);
  return {
    ok: true,
    blocked: inspection.blockers.length > 0,
    blockers: inspection.blockers,
    summary: inspection.summary,
    message: inspection.blockers.length
      ? '发现示例与非示例数据交叉关联，禁止清理。未修改任何数据。'
      : '预检查通过；尚未删除任何数据。确认后将重新检查并执行清理。'
  };
}

async function deleteAll(db, openid) {
  const inspection = await inspectForDeletion(db, openid);
  if (inspection.blockers.length) {
    return {
      ok: false,
      blocked: true,
      blockers: inspection.blockers,
      message: '发现示例与非示例数据交叉关联，已停止删除；未修改任何数据。'
    };
  }

  const remove = async (name, rows) => {
    let count = 0;
    for (const row of rows) {
      await db.collection(name).doc(row._id).remove();
      count++;
    }
    return count;
  };
  const deleted = {};
  for (const name of ['lesson_log_versions', 'bookings', 'packages', 'teacher_internal', 'invite_codes', 'teachers', 'users']) {
    deleted[name] = await remove(name, inspection.planned[name]);
  }
  return { ok: true, deleted, message: '已安全清理示例数据' };
}

const KNOWN_DEMO_IDS = {
  users: ['user_admin_demo', 'user_student_001', 'user_student_002', 'user_teacher_001', 'user_teacher_002', 'user_teacher_003'],
  teachers: ['teacher_001', 'teacher_002', 'teacher_003'],
  packages: ['pkg_001', 'pkg_002', '7a5dc1ed6b2f84300097796a3bfa1e8c'],
  bookings: ['bkg_001', 'bkg_002', 'bkg_003'],
  invite_codes: ['code_demo_001', 'code_demo_003'], // code_demo_002 is retained because a real account has used it.
  teacher_internal: ['ti_teacher_001', 'ti_teacher_002', 'ti_teacher_003']
};


async function validateKnownDemoTagging(db, openid) {
  const data = {};
  for (const name of NAMES) data[name] = await all(db, name);
  const knownIds = Object.fromEntries(NAMES.map(name => [
    name, new Set(KNOWN_DEMO_IDS[name] || [])
  ]));
  const byId = Object.fromEntries(NAMES.map(name => [
    name, new Map(data[name].map(row => [row._id, row]))
  ]));
  const safeIds = Object.fromEntries(NAMES.map(name => [name, new Set()]));
  const errors = [];

  for (const [name, ids] of Object.entries(KNOWN_DEMO_IDS)) {
    for (const id of ids) {
      const row = byId[name].get(id);
      if (!row) {
        errors.push(name + '/' + id + ': 已知种子记录不存在，无法确认是否可标记');
      } else if (name === 'users' && row.role === 'admin') {
        // Administrator identities are never examples and must never be retagged or deleted.
        continue;
      } else if (row._openid === openid) {
        // Preserve the currently authenticated administrator identity.
        continue;
      } else if (row.isDemo !== false && row.dataOrigin !== 'real') {
        safeIds[name].add(id);
      } else {
        errors.push(name + '/' + id + ': 记录已明确标记为真实数据，拒绝覆盖示例标记');
      }
    }
  }

  const isSafeLink = (name, id) => {
    const row = id ? byId[name].get(id) : null;
    return Boolean(row && (isDemo(row) || safeIds[name].has(id)));
  };
  const dependentsAreSafe = (collection, field, id) => data[collection]
    .filter(row => row[field] === id)
    .every(row => isDemo(row) || safeIds[collection].has(row._id));
  const userByOpenidIsSafe = value => {
    const users = data.users.filter(row => row._openid === value);
    return users.length > 0 && users.every(row => isDemo(row) || safeIds.users.has(row._id));
  };

  let changed = true;
  while (changed) {
    changed = false;
    for (const [name, ids] of Object.entries(KNOWN_DEMO_IDS)) {
      for (const id of ids) {
        if (!safeIds[name].has(id)) continue;
        const row = byId[name].get(id);
        let safe = true;

        if (name === 'users') {
          safe = dependentsAreSafe('teachers', 'userId', id)
            && dependentsAreSafe('packages', 'studentId', id)
            && dependentsAreSafe('bookings', 'studentId', id)
            && (!row._openid || dependentsAreSafe('invite_codes', 'usedByOpenid', row._openid));
        } else if (name === 'teachers') {
          safe = isSafeLink('users', row.userId)
            && dependentsAreSafe('teacher_internal', 'teacherId', id)
            && dependentsAreSafe('packages', 'teacherId', id)
            && dependentsAreSafe('bookings', 'teacherId', id);
        } else if (name === 'packages') {
          const teacher = byId.teachers.get(row.teacherId);
          safe = isSafeLink('users', row.studentId)
            && isSafeLink('teachers', row.teacherId)
            && Boolean(teacher && isSafeLink('users', teacher.userId))
            && dependentsAreSafe('bookings', 'packageId', id);
        } else if (name === 'bookings') {
          const teacher = byId.teachers.get(row.teacherId);
          const pkg = row.packageId ? byId.packages.get(row.packageId) : null;
          safe = isSafeLink('users', row.studentId)
            && isSafeLink('teachers', row.teacherId)
            && Boolean(teacher && isSafeLink('users', teacher.userId))
            && (!row.packageId || Boolean(pkg && isSafeLink('packages', row.packageId)))
            && (row.type !== 'formal' || Boolean(pkg))
            && (!pkg || (pkg.studentId === row.studentId && pkg.teacherId === row.teacherId))
            && data.lesson_log_versions.filter(item => item.bookingId === id).every(isDemo);
        } else if (name === 'invite_codes') {
          safe = !row.usedByOpenid || userByOpenidIsSafe(row.usedByOpenid);
        } else if (name === 'teacher_internal') {
          const teacher = byId.teachers.get(row.teacherId);
          safe = Boolean(teacher && isSafeLink('teachers', row.teacherId) && isSafeLink('users', teacher.userId));
        }

        if (!safe) {
          safeIds[name].delete(id);
          changed = true;
        }
      }
    }
  }

  for (const [name, ids] of Object.entries(KNOWN_DEMO_IDS)) {
    for (const id of ids) {
      const row = byId[name].get(id);
      if (name === 'users' && row && row.role === 'admin') continue;
      if (row && row._openid === openid) continue;
      if (row && !safeIds[name].has(id)
        && !errors.some(message => message.startsWith(name + '/' + id + ':'))) {
        errors.push(name + '/' + id + ': 关联记录存在真实数据或无法完整核验，拒绝标记');
      }
    }
  }

  return { safeIds, errors: [...new Set(errors)] };
}
async function tagKnownDemoRecords(db, openid) {
  try {
    return await db.runTransaction(async tx => {
      const preflight = await validateKnownDemoTagging(tx, openid);
      if (preflight.errors.length) {
        return {
          ok: false,
          tagged: {},
          skipped: {},
          errors: preflight.errors,
          message: '示例数据预检未通过，未修改任何数据；请先核对失败清单。'
        };
      }

      const counts = {};
      const skipped = {};
      for (const [name, ids] of Object.entries(KNOWN_DEMO_IDS)) {
        let count = 0;
        let skippedAdmin = 0;
        for (const id of ids) {
          if (!preflight.safeIds[name].has(id)) continue;
          const ref = tx.collection(name).doc(id);
          const result = await ref.get();
          const record = result && result.data;
          if (!record) throw new Error(`${name}/${id}: 预检后记录不存在，事务已取消`);
          if (name === 'users' && record.role === 'admin') {
            skippedAdmin++;
            continue;
          }
          if (record._openid === openid) {
            skippedAdmin++;
            continue;
          }
          if (record.isDemo === false || record.dataOrigin === 'real') {
            throw new Error(`${name}/${id}: 记录已明确标记为真实数据，事务已取消`);
          }
          await ref.update({
            data: { isDemo: true, dataOrigin: 'demo', demoTaggedAt: new Date().toISOString() }
          });
          count++;
        }
        counts[name] = count;
        if (skippedAdmin) skipped[name] = skippedAdmin;
      }
      return {
        ok: true,
        tagged: counts,
        skipped,
        message: '已核验并标记已知示例记录；管理员账号和当前管理员身份均已跳过'
      };
    });
  } catch (error) {
    return {
      ok: false,
      tagged: {},
      skipped: {},
      errors: [error.message || '示例数据标记失败'],
      message: '示例数据标记失败，事务已回滚；未提交任何标记。'
    };
  }
}

module.exports = { isDemo, filterOperationalData, list, previewDelete, deleteAll, tagKnownDemoRecords };
