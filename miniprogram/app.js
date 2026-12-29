'use strict';

App({
  globalData: {
    version: '1.0.0',
    appName: '青伴课堂管理小程序1.0',
    dataMode: 'demo',
    activeViewRole: 'admin',
    isRealAdmin: false,
    userRole: 'guest',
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
    const savedView = wx.getStorageSync('qb_view_role');
    if (['admin', 'teacher', 'student'].includes(savedView)) {
      this.globalData.activeViewRole = savedView;
    }
    this.refreshSession({ redirect: true });
  },

  async refreshSession({ redirect = true } = {}) {
    try {
      const requestedMode = this.globalData.dataMode === 'real' ? 'real' : 'demo';
      const response = await wx.cloud.callFunction({
        name: 'authService',
        data: { action: 'getSession', dataMode: requestedMode }
      });
      const session = response && response.result;
      if (!session || !session.ok) throw new Error((session && session.error) || '无法取得账号状态');

      const isRealAdmin = session.role === 'admin' && session.isRealAdmin === true;
      this.globalData.isRealAdmin = isRealAdmin;
      this.globalData.userRole = session.role || 'guest';
      this.globalData.userName = session.name || '';
      this.globalData.dataMode = session.dataMode === 'real' ? 'real' : 'demo';
      if (!isRealAdmin) {
        this.globalData.activeViewRole = session.role || 'student';
      } else if (!['admin', 'teacher', 'student'].includes(this.globalData.activeViewRole)) {
        this.globalData.activeViewRole = 'admin';
      }

      if (!session.loginAllowed) {
        this.globalData.isRealAdmin = false;
        this.globalData.userRole = 'guest';
        if (redirect) wx.reLaunch({ url: '/pages/auth/index' });
        return false;
      }

      if (redirect) {
        const routeMap = {
          admin: '/pages/admin/preview/index',
          teacher: '/pages/teacher/workspace/index',
          student: '/pages/student/teachers/index'
        };
        wx.reLaunch({ url: routeMap[this.globalData.activeViewRole] || routeMap[this.globalData.userRole] });
      }
      return true;
    } catch (error) {
      this.globalData.isRealAdmin = false;
      this.globalData.userRole = 'guest';
      this.globalData.userName = '';
      if (redirect) wx.reLaunch({ url: '/pages/auth/index' });
      return false;
    }
  },

  setDataMode(mode) {
    if (!this.globalData.isRealAdmin) return false;
    if (mode !== 'demo' && mode !== 'real') return false;
    this.globalData.dataMode = mode;
    wx.setStorageSync('qb_data_mode', mode);
    return true;
  },

  async switchViewRole(targetRole) {
    if (!this.globalData.isRealAdmin) return false;
    const allowed = ['admin', 'teacher', 'student'];
    if (!allowed.includes(targetRole)) return false;
    try {
      const response = await wx.cloud.callFunction({
        name: 'authService',
        data: {
          action: 'switchView',
          viewRole: targetRole,
          dataMode: this.globalData.dataMode
        }
      });
      const result = response && response.result;
      if (!result || !result.ok || result.activeViewRole !== targetRole) return false;
      this.globalData.activeViewRole = targetRole;
      wx.setStorageSync('qb_view_role', targetRole);
      const routeMap = {
        admin: '/pages/admin/preview/index',
        teacher: '/pages/teacher/workspace/index',
        student: '/pages/student/teachers/index'
      };
      wx.reLaunch({ url: routeMap[targetRole] });
      return true;
    } catch (error) {
      return false;
    }
  }
});
