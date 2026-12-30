App({
  globalData: {
    version: '1.0.0',
    appName: '青伴课堂管理小程序1.0',
    dataMode: 'demo',
    activeViewRole: 'admin',
    isRealAdmin: false,
    userRole: 'student',
    userName: '',
    userId: '',
    accountId: '',
    teacherId: '',
    studentId: '',
    accountStatus: 'active',
    expiresAt: null,
    loginAllowed: true,
    sessionReady: false,
    isoDismissed: false
  },

  onLaunch() {
    if (wx.cloud) {
      wx.cloud.init({ env: 'qingban-d7gh55yzicbb4efe6', traceUser: true });
    }
    const savedMode = wx.getStorageSync('qb_data_mode');
    if (savedMode === 'demo' || savedMode === 'real') this.globalData.dataMode = savedMode;
    const savedRole = wx.getStorageSync('qb_active_view_role');
    if (savedRole === 'admin' || savedRole === 'teacher' || savedRole === 'student') {
      this.globalData.activeViewRole = savedRole;
    }
    this.loadSession();
  },

  loadSession() {
    if (!wx.cloud || !wx.cloud.callFunction) {
      this.globalData.sessionReady = true;
      return Promise.resolve(this.globalData);
    }
    return wx.cloud.callFunction({
      name: 'authService',
      data: { action: 'getSession', dataMode: this.globalData.dataMode }
    }).then((res) => {
      const r = (res && res.result) || {};
      if (r.ok) {
        this.globalData.isRealAdmin = !!r.isRealAdmin;
        this.globalData.userRole = r.role || 'student';
        this.globalData.userName = r.name || '';
        this.globalData.userId = r.userId || r.accountId || '';
        this.globalData.accountId = r.accountId || r.userId || '';
        this.globalData.teacherId = r.teacherId || (r.role === 'teacher' ? (r.userId || r.accountId || '') : '');
        this.globalData.studentId = r.studentId || (r.role === 'student' ? (r.userId || r.accountId || '') : '');
        this.globalData.accountStatus = r.status || 'active';
        this.globalData.expiresAt = r.expiresAt || null;
        this.globalData.loginAllowed = r.loginAllowed !== false;
      }
      this.globalData.sessionReady = true;
      return this.globalData;
    }).catch(() => {
      this.globalData.sessionReady = true;
      return this.globalData;
    });
  },

  setDataMode(mode) {
    if (mode !== 'demo' && mode !== 'real') return false;
    if (mode === 'real' && !this.globalData.isRealAdmin) {
      wx.showToast({ title: '仅管理员可切至真实数据', icon: 'none' });
      return false;
    }
    this.globalData.dataMode = mode;
    wx.setStorageSync('qb_data_mode', mode);
    return true;
  },

  switchViewRole(targetRole) {
    const allowed = ['admin', 'teacher', 'student'];
    if (!allowed.includes(targetRole)) return false;
    if (!this.globalData.isRealAdmin && this.globalData.dataMode !== 'demo') {
      wx.showToast({ title: '仅管理员可切换端视角', icon: 'none' });
      return false;
    }
    this.globalData.activeViewRole = targetRole;
    wx.setStorageSync('qb_active_view_role', targetRole);
    const routeMap = {
      admin: '/pages/admin/preview/index',
      teacher: '/pages/teacher/workspace/index',
      student: '/pages/student/teachers/index'
    };
    wx.reLaunch({ url: routeMap[targetRole] });
    return true;
  }
});
