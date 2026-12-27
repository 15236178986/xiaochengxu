const fs = require('node:fs');
const path = 'miniprogram/pages/admin/teachers/index.js';
let source = fs.readFileSync(path, 'utf8');

source = source.replace(
  `    detailModalVisible: false,\n    detailModalVisible: false,`,
  `    detailModalVisible: false,`
);
source = source.replace(
  `      detailModalVisible: true,\n      detailModalVisible: true,`,
  `      detailModalVisible: true,`
);
source = source.replace(
  `  onCloseDetails() { this.setData({ detailModalVisible: false }); },\n  noop() {},\n  onCloseDetails() { this.setData({ detailModalVisible: false }); },\n  noop() {},`,
  `  onCloseDetails() { this.setData({ detailModalVisible: false }); },\n  noop() {},`
);
fs.writeFileSync(path, source);
