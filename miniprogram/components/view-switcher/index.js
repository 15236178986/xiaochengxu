Component({
  data: {
    showHeader: true,
    isRealAdmin: false,
    activeRole: 'admin',
    mode: 'demo',
    isoDismissed: false
  },
  lifetimes: {
    attached() { this.syncState(); }
  },
  pageLifetimes: {
    show() { this.syncState(); }
  },
  methods: {
    syncState() {
      const app = getApp();
      const gd = (app && app.globalData) || {};
      this.setData({
        isRealAdmin: !!gd.isRealAdmin,
        activeRole: gd.activeViewRole || 'admin',
        mode: gd.dataMode || 'demo',
        isoDismissed: !!gd.isoDismissed
      });
    },
    onSwitch(e) {
      const role = e.currentTarget.dataset.role;
      if (getApp().switchViewRole(role)) {
        this.setData({ activeRole: role });
      }
    },
    onSetMode(e) {
      const m = e.currentTarget.dataset.mode;
      const app = getApp();
      if (app.setDataMode(m)) {
        this.setData({ mode: m });
        wx.showToast({ title: m === 'demo' ? '已切至演示数据' : '已切至真实数据', icon: 'none' });
        const pages = getCurrentPages();
        const cur = pages[pages.length - 1];
        if (cur && typeof cur.onShow === 'function') cur.onShow();
      }
    },
    onDismissIso() {
      getApp().globalData.isoDismissed = true;
      this.setData({ isoDismissed: true });
    }
  }
});
