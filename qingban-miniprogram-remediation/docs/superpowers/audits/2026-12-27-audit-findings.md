# 青伴课堂 2.0 源码审计与修复记录

日期：2026-12-27  
分支：`classroom-remediation-audit-20261227`

## 本轮确认的根因

### 1. 学员端多视频没有实现端内播放
原实现只展示视频条目，点击后弹窗复制链接并提示前往外部应用。原有测试只断言页面包含 `portfolioVideos`，因此把“有列表”误判成“可观看”。

**修复：**
- 新增 `miniprogram/utils/videoPlayback.js`，区分 CloudBase 文件、直接视频文件 URL 和第三方平台网页链接。
- CloudBase `cloud://` 文件 ID 先通过 `wx.cloud.getTempFileURL` 转换为临时 HTTPS 地址。
- 可识别的 MP4/HLS/MOV/M4V/WEBM 地址使用小程序原生 `<video>` 播放器。
- 哔哩哔哩、网盘等平台页面不误传给 `<video src>`，保留外部复制链接和提取码的回退。
- 新增行为测试覆盖云文件 URL、MP4/HLS、第三方链接和临时 URL 缺失。

**边界：** GitHub CI 不能替代微信开发者工具和真机播放验证；实际播放还需检查文件编码、平台支持、域名策略及网络环境。

### 2. 管理员云函数缺少分页读取函数
`cloudfunctions/admin/index.js` 在总览、课程列表、回执版本和 XLSX/CSV 导出等路径调用 `getAllRows()`，但文件既未定义该函数，也未导入它。该路径会在运行时触发 `ReferenceError`。原测试没有调用云函数入口，未能发现。

**修复：**
- 新增 `cloudfunctions/admin/paginatedRows.js`。
- 分页读取返回统一的 `{ data: rows }` 结构，兼容现有调用方。
- 将管理员云函数中的集合读取全部改为显式调用 `getAllRows(db, collectionName, where)`。
- 新增 235 条跨页读取行为测试及 admin/index.js 接线测试。

## CI 与测试证据

- 已修正 `.github/workflows/ci-qingban.yml`，使审计分支也能触发工作流；此前工作流仅监听旧整改分支。
- 在提交 `ab53a09b5340de922ce857f87518d0e6b94551f3` 上，Actions Run `52105131133` 完成，结论 success。
- 该次运行：119 项测试全部通过；JavaScript 语法检查通过；JSON/WXML 结构检查通过；五个 CloudBase 云函数部署 ZIP 构建并上传成功。
- 该次构建产物：Artifact `17973769268`（五个云函数包）。
- 随后增加了 admin/index.js 与分页 helper 的接线测试；最新提交 `f7ea54992bc57de958ddf7987b8eca33779ca465` 的新 CI 运行需单独核实，不能沿用前一次 119/119 的结果。

## 尚未验收

1. 微信开发者工具编译、页面布局、视频实际播放和三角色真机操作。
2. 管理端、教师端、学员端与 CloudBase 云函数的真实身份端到端联调。
3. 示例数据清理在隔离环境的完整关联阻断验证。
4. 试课次数、管理赠课、老师赠课额度、正课课时扣退和并发重复请求。
5. 24 小时管理员审核、48 小时家长确认、自动放行/自动消课、回执修改重审、追回、作废、冲正的时间边界和幂等测试。
6. 全站视觉统一与窄屏、键盘、长备注、底部导航遮挡回归。
7. 当前可见 CloudBase 凭证为单环境凭证，仅能列出 `qingban-d7gh55yzicbb4efe6`。这是生产环境；当前没有可确认的独立 staging 环境。未创建收费环境，未对生产数据库执行写入/删除，也未部署云函数或发布小程序。

## 交付边界

当前分支仅用于审计和修复。CI 构建的 ZIP 是候选部署包，不代表已部署。不得合并 PR、部署云函数或发布小程序，直至隔离环境和端到端验收完成。
