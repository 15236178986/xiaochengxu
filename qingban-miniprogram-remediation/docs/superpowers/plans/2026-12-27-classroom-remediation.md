# 青伴课堂 2.0 整改计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 修复管理交互、示例隔离、教师多媒体展示和 XLSX 导出。
**Architecture:** 沿用微信原生小程序、CloudBase 云函数/NoSQL/云存储，采用兼容式扩展。
**Tech Stack:** JS/WXML/WXSS、wx-server-sdk、Node.js、SheetJS。
**Spec:** `docs/superpowers/specs/2026-12-27-classroom-remediation-design.md`

## Global Constraints
- 不改变既定消课、回执、课时包、正课、试课、赠课规则。
- 教师公开资料自主编辑；管理员预览只读。
- 示例默认不进入真实统计、普通列表和导出。
- 不删除未明确识别为示例的记录；真实关联数据不得级联删除。
- 媒体文件存云存储；真机回归前不部署、不发布。

## Review Focus
旧 `videoUrl` 兼容；线上示例只按种子 ID 识别；示例关联真实记录时阻止删除；缺少视频封面/说明仍可展示；Excel 特殊字符和大量行可打开。

---

### Task 1：盘点备份
- [x] 归档并校验 SHA256（两个上传 ZIP 完整性通过；基础包 manifest 95/95 SHA256 匹配）。
- [x] 对照 `db-init/*.json` 核对示例 ID 与跨集合关系；线上匹配情况仍待只读核验，不写数据库。

### Task 2：示例与管理员标识
**Files:** `db-init/*.json`、`cloudfunctions/admin/index.js`、`cloudfunctions/student/index.js`、管理端 dashboard/teachers/packages 页面。
- [x] 示例统一 `isDemo:true`、`dataOrigin:'demo'`；真实新记录写 `dataOrigin:'real'`。
- [x] 管理端指标、待办、选择器、课时包列表、公开教师列表和导出排除示例。
- [ ] 增加示例清单、关联预览、安全停用/清理；管理员显示管理号且不进入普通统计。
- [x] 用隔离模拟数据库测试示例过滤、读取失败 fail-closed、关联删除保护；未对线上数据执行清理。

### Task 3：教师详情弹窗
**Files:** `miniprogram/pages/admin/teachers/index.{js,wxml,wxss}`
- [x] 详情改可滚动弹窗/抽屉，关闭后保留筛选状态。
- [x] 内部评级、审核、违约处置、赠课额度分区；额度独立卡片显示余额、发放和记录。
- [ ] 测试窄屏、键盘、长备注和底部导航遮挡（待微信开发者工具/真机）。

### Task 4：教师多媒体资料
**Files:** `cloudfunctions/teacher/index.js`、`miniprogram/pages/teacher/profile/*`
- [x] 定义并校验 `portfolioImages[]`、`portfolioVideos[]`，兼容旧照片/视频字段。
- [x] 教师端支持上传/外链、标题、说明、封面、排序、删除和预览。
- [x] 服务端仅开放公开资料字段，拒绝改内部评级、额度、审核状态（沿用字段白名单更新）。

### Task 5：学员端展示
**Files:** `cloudfunctions/student/index.js`、`miniprogram/pages/student/detail/*`
- [x] 公开接口返回清洗后的作品集，不泄露内部字段。
- [x] 多视频独立展示；CloudBase 文件 ID 转临时 HTTPS，支持小程序原生 video 播放器；直链 MP4/HLS 等可播放，第三方平台链接保留复制回退；旧版单视频字段兼容。

### Task 6：XLSX 导出
**Files:** `cloudfunctions/admin/package.json`、锁文件、`cloudfunctions/admin/index.js`、管理端 dashboard。
- [x] 加固定版本 SheetJS CE 0.20.3 官方包依赖，抽离工作簿生成函数。
- [x] 新增 `exportXlsx`，沿用筛选、排除示例及示例关联账号/课时包，上传云存储。
- [x] 前端下载并 `wx.openDocument`；基础字段与过滤逻辑测试通过。实际 SheetJS round-trip 由 GitHub CI 验证，特殊字符/大数据量仍待扩展。

### Task 7：视觉与回归
- [ ] 统一按钮、卡片、弹窗、标签和窄屏样式（本轮完成教师详情弹窗及作品集局部样式，尚未完成全局统一）。
- [x] JS 语法、JSON、Node 测试及 WXML 标签结构本地检查通过；微信开发者工具编译仍待验证。
- [ ] 管理员/真实教师/真实学员回归上述功能及原有预约消课流程（待真机；不使用真实业务数据做破坏性测试）。
- [ ] 新归档和 SHA256；未经确认不部署、不发布。


### Task 8：管理员分页读取运行时缺陷
**Files:** `cloudfunctions/admin/index.js`、`cloudfunctions/admin/paginatedRows.js`、`tests/adminPagination.test.js`
- [x] 修复管理员云函数调用未定义 `getAllRows()` 的问题，统一导入分页 helper。
- [x] 覆盖 235 条跨页读取、管理员云函数接线，以及注入隔离数据库执行 `getDashboard` handler。
- [x] GitHub Actions 最新运行 123/123 测试通过；五个函数 ZIP 构建成功。此项不代表真实 CloudBase 生产部署或真机联调完成。
