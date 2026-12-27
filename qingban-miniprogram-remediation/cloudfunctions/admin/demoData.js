const crypto = require('crypto');
const NAMES = ['users', 'teachers', 'packages', 'bookings', 'invite_codes', 'teacher_internal', 'lesson_log_versions'];

function isDemo(row) {
  if (!row || row.isDemo === false || row.dataOrigin === 'real') return false;
  return row.isDemo === true || row.isExample === true || row.isTest === true || row.dataOrigin === 'demo';
}

function filterOperationalData({ users = [], teachers = [], packages = [], bookings = [], codes = [], internals = [] } = {}) {
  const demoUsers = users.filter(isDemo);
  const demoUserIds = new Set(demoUsers.map(row => row._id));
  const demoOpenids = new Set(demoUsers.map(row => row._openid).filter(Boolean));

  const adminTeacherIds = new Set(users.filter(row => row.role === 'admin').map(row => row.teacherId).filter(Boolean));
  const demoTeachers = teachers.filter(row => isDemo(row) || demoUserIds.has(row.userId));
  const excludedTeacherIds = new Set([...demoTeachers.map(row => row._id), ...adminTeacherIds]);

  const demoPackages = packages.filter(row =>
    isDemo(row) || demoUserIds.has(row.studentId) || excludedTeacherIds.has(row.teacherId)
  );
  const demoPackageIds = new Set(demoPackages.map(row => row._id));

  const demoBookings = bookings.filter(row =>
    isDemo(row) || demoUserIds.has(row.studentId) || excludedTeacherIds.has(row.teacherId) || demoPackageIds.has(row.packageId)
  );
  const demoCodes = codes.filter(row => isDemo(row) || demoOpenids.has(row.usedByOpenid));
  const demoInternals = internals.filter(row => isDemo(row) || excludedTeacherIds.has(row.teacherId));

  return {
    users: users.filter(row => !isDemo(row)),
    teachers: teachers.filter(row => !excludedTeacherIds.has(row._id)),
    packages: packages.filter(row => !demoPackages.includes(row)),
    bookings: bookings.filter(row => !demoBookings.includes(row)),
    codes: codes.filter(row => !demoCodes.includes(row)),
    internals: internals.filter(row => !demoInternals.includes(row))
  };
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
    const rows = await all(db, name);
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
  for (const name of NAMES) data[name] = await all(db, name);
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

const KNOWN_DEMO_OPENID_HASHES = {
  user_admin_demo: '70755e69489271c360b4ab982fb8dec9426037e42c147e79865ca4dd404438fd',
  user_student_001: 'e090103974e6d929822ae39051d91a64e266df65f889d4c62df2aeb3b84d6a3c',
  user_student_002: '00cbcfda0b554513eb296b025e7492df7d36666ec5681595549836d8f39c3ff3',
  user_teacher_001: '397491e666108a91202cb4c9e2ca7ebdcd3d83243164c55973142b318638c042',
  user_teacher_002: '29fb0f6aa19c877ee1baf7d71b2cb7aa24981f920303241ff1ea2349e9afc4c1',
  user_teacher_003: 'b1ec31e7e3cc057e5eb70e21967fcf24e0f49ce92ca574f946d93bae7b34dda3'
};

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
      } else if (name === 'users' && KNOWN_DEMO_OPENID_HASHES[id]) {
        const actualHash = row._openid
          ? crypto.createHash('sha256').update(String(row._openid)).digest('hex')
          : '';
        if (actualHash !== KNOWN_DEMO_OPENID_HASHES[id]) {
          errors.push(name + '/' + id + ': 当前微信身份与种子身份不一致，已保护，需人工核验');
          continue;
        }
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
  const preflight = await validateKnownDemoTagging(db, openid);
  const safeIds = preflight.safeIds;
  const counts = {};
  const skipped = {};
  const errors = [...preflight.errors];
  const getById = async (collection, id) => {
    if (!id) return null;
    const result = await db.collection(collection).doc(id).get();
    return result && result.data ? result.data : null;
  };
  const requireDemoLink = async (collection, id, description) => {
    const linked = await getById(collection, id);
    if (!linked) throw new Error(`${description}不存在或无法读取`);
    if (!isDemo(linked)) throw new Error(`${description}未明确标记为示例`);
    return linked;
  };

  for (const [name, ids] of Object.entries(KNOWN_DEMO_IDS)) {
    let count = 0;
    let skippedCurrentAdmin = 0;
    for (const id of ids) {
      if (!safeIds[name].has(id)) continue;
      try {
        const result = await db.collection(name).where({ _id: id }).limit(1).get();
        if (!result || !Array.isArray(result.data)) {
          errors.push(`${name}/${id}: 查询返回无效结果，无法核验记录`);
          continue;
        }
        const record = result.data[0];
        if (!record) {
          errors.push(`${name}/${id}: 已知种子记录不存在，无法确认是否可标记`);
          continue;
        }
        if (record._openid === openid) {
          skippedCurrentAdmin++;
          continue;
        }
        if (record.isDemo === false || record.dataOrigin === 'real') {
          errors.push(`${name}/${id}: 记录已明确标记为真实数据，拒绝覆盖示例标记`);
          continue;
        }

        // Do not mark a known seed row as demo if its current relationships point
        // to a real or unknown account. The link check runs after parent rows have
        // been tagged, because KNOWN_DEMO_IDS is ordered parent-first.
        if (name === 'teachers') {
          await requireDemoLink('users', record.userId, '教师所属账号');
        } else if (name === 'packages') {
          await requireDemoLink('users', record.studentId, '课时包所属学员');
          const teacher = await requireDemoLink('teachers', record.teacherId, '课时包所属教师');
          await requireDemoLink('users', teacher.userId, '教师所属账号');
        } else if (name === 'bookings') {
          await requireDemoLink('users', record.studentId, '课程所属学员');
          const teacher = await requireDemoLink('teachers', record.teacherId, '课程所属教师');
          await requireDemoLink('users', teacher.userId, '教师所属账号');
          if (record.packageId) {
            const pkg = await requireDemoLink('packages', record.packageId, '课程关联课时包');
            if (pkg.studentId !== record.studentId || pkg.teacherId !== record.teacherId) {
              throw new Error('课程与课时包归属不匹配');
            }
          } else if (record.type === 'formal') {
            throw new Error('正课课程缺少关联课时包');
          }
        } else if (name === 'invite_codes' && record.usedByOpenid) {
          const linked = await db.collection('users').where({ _openid: record.usedByOpenid }).limit(1).get();
          if (!linked || !Array.isArray(linked.data) || !linked.data[0] || !isDemo(linked.data[0])) {
            throw new Error('邀请码已被真实账号或未知账号使用');
          }
        } else if (name === 'teacher_internal') {
          const teacher = await requireDemoLink('teachers', record.teacherId, '内部档案所属教师');
          await requireDemoLink('users', teacher.userId, '教师所属账号');
        }

        await db.collection(name).doc(id).update({
          data: { isDemo: true, dataOrigin: 'demo', demoTaggedAt: new Date().toISOString() }
        });
        count++;
      } catch (error) {
        errors.push(`${name}/${id}: ${error.message || '更新失败'}`);
      }
    }
    counts[name] = count;
    if (skippedCurrentAdmin) skipped[name] = skippedCurrentAdmin;
  }
  if (errors.length) {
    return { ok: false, tagged: counts, skipped, errors, message: '部分示例记录未能标记，请检查失败清单；不得据此清理数据。' };
  }
  return { ok: true, tagged: counts, skipped, message: '已核验并标记已知示例记录；当前管理员账号已跳过' };
}

module.exports = { isDemo, filterOperationalData, list, previewDelete, deleteAll, tagKnownDemoRecords };
