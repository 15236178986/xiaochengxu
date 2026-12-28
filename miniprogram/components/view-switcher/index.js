Component({
  data: { isRealAdmin: false, activeRole: 'admin', dataMode: 'demo' },
  lifetimes: {
    attached() {
      const app = getApp();
      this.setData({
        isRealAdmin: app.globalData.isRealAdmin,
        activeRole: app.globalData.activeViewRole,
        dataMode: app.globalData.dataMode
      });
    }
  },
  methods: {
    onSwitch(e) {
      const role = e.currentTarget.dataset.role;
      getApp().switchViewRole(role);
    }
  }
});
