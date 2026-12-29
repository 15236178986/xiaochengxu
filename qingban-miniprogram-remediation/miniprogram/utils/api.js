function callCloud(name, data) {
  const app = getApp();
  const globalData = app.globalData || {};
  const payload = { ...(data || {}) };
  const verifiedAdmin = Boolean(
    globalData.user &&
    globalData.user.role === 'admin' &&
    globalData.isRealAdmin === true
  );

  if (verifiedAdmin) {
    payload.dataMode = payload.dataMode === 'demo' ? 'demo' : (payload.dataMode === 'real' ? 'real' : (globalData.dataMode === 'demo' ? 'demo' : 'real'));
    payload.previewRole = globalData.previewRole || '';
    if (name === 'teacher' && globalData.previewRole === 'teacher') {
      payload.previewTeacherId = globalData.previewTeacherId || '';
    }
    if (name === 'student' && globalData.previewRole === 'student') {
      payload.previewStudentId = globalData.previewStudentId || '';
    }
  } else {
    delete payload.dataMode;
    delete payload.previewTeacherId;
    delete payload.previewStudentId;
    delete payload.previewRole;
  }

  return wx.cloud.callFunction({ name, data: payload }).then(res => {
    const result = res && res.result ? res.result : { ok: false, message: '云函数返回为空' };
    if (!result.ok && result.message) wx.showToast({ title: result.message, icon: 'none', duration: 2500 });
    return result;
  }).catch(err => {
    console.error(`[cloud:${name}]`, err);
    wx.showToast({ title: '网络或云函数调用失败', icon: 'none' });
    return { ok: false, message: err.message || '调用失败' };
  });
}
function isRealAdmin() { const app = getApp(); return Boolean(app.globalData.user && app.globalData.user.role === 'admin' && app.globalData.isRealAdmin === true); }
function canWriteTeacherActions() {
  const app = getApp();
  const globalData = app.globalData || {};
  if (!isRealAdmin()) return true;
  return globalData.previewRole === 'teacher' && globalData.dataMode === 'demo' && Boolean(globalData.previewTeacherId);
}
function ensureRole(expectedRole) { const app = getApp(), user = app.globalData.user; if (!user) { wx.reLaunch({ url: '/pages/login/index' }); return false; } if (isRealAdmin()) { app.globalData.previewRole = expectedRole; return true; } if (user.role !== expectedRole) { wx.reLaunch({ url: app.getHomeByRole(user.role) }); return false; } return true; }
function formatDateTime(iso) { if (!iso) return '未设置'; const d = new Date(iso); if (Number.isNaN(d.getTime())) return String(iso); const p = n => n < 10 ? `0${n}` : `${n}`; return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; }
const STATUS_MAP = { pending_teacher:'待老师接受', confirmed:'待上课', teacher_rejected:'老师已拒绝', pending_review:'待管理员审核', revision_required:'待教师修改', pending_parent_confirm:'待家长确认', pending_confirm:'旧版待确认', completed:'已完成', reversed:'已冲正', recalled:'已追回', voided:'已作废', cancelled:'已取消', no_show:'爽约扣课时' };
const TYPE_MAP = { trial:'试课', comp_trial:'补偿试课', formal:'正课', courtesy:'客情补偿', gift:'旧版赠课', teacher_gift:'老师赠课', management_gift:'管理赠课', other_nonformal:'其他非正课' };
const PKG_STATUS_MAP = { active:'进行中', pending_close:'待确认结单', closed:'已结单' };
module.exports = { callCloud, ensureRole, isRealAdmin, canWriteTeacherActions, formatDateTime, STATUS_MAP, TYPE_MAP, PKG_STATUS_MAP };
