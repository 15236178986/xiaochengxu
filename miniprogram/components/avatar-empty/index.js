Component({
  properties: { src: { type: String, value: '' }, name: { type: String, value: '' } },
  data: { initial: '师' },
  observers: {
    name(val) { this.setData({ initial: val ? String(val).trim().charAt(0) : '师' }); }
  }
});
