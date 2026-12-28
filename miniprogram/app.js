App({
  globalData: {
    version: '1.0.0',
    appName: '青伴课堂管理小程序1.0',
    dataMode: 'demo', // demo | real（仅真实管理员可切换）
    activeViewRole: 'admin', // admin | teacher | student（复用真实功能页面）
    isRealAdmin: false,
    userRole: 'student',
    userName: ''
  },

  onLaunch() {
    if (wx.cloud) {
      wx.cloud.init({
        env: 'qingban-d7gh55yzicbb4efe6',
        traceUser: true
      });
    }
    const savedMode = wx.getStorageSync('qb_data_mode');
    if (savedMode === 'demo' || savedMode === 'real') {
      this.globalData.dataMode = savedMode;
    }
  },

  setDataMode(mode) {
    if (!this.globalData.isRealAdmin) {
      return false;
    }
    if (mode !== 'demo' && mode !== 'real') {
      return false;
    }
    this.globalData.dataMode = mode;
    wx.setStorageSync('qb_data_mode', mode);
    return true;
  },

  switchViewRole(targetRole) {
    if (!this.globalData.isRealAdmin) {
      return false;
    }
    const allowed = ['admin', 'teacher', 'student'];
    if (!allowed.includes(targetRole)) return false;
    this.globalData.activeViewRole = targetRole;
    const routeMap = {
      admin: '/pages/admin/preview/index',
      teacher: '/pages/teacher/workspace/index',
      student: '/pages/student/teachers/index'
    };
    wx.reLaunch({ url: routeMap[targetRole] });
    return true;
  }
});
