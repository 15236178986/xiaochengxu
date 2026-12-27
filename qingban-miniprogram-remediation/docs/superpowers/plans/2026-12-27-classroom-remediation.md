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

### Task 9：回执重复提交状态保护
- [x] 三套业务入口只允许 confirmed 首次提交或 revision_required 修改重提。
- [x] pending_review、pending_parent_confirm、pending_confirm 三种状态均有拒绝重复提交的回归测试。
- [x] RED 复现9项失败后修复，后续 CI 通过。

### Task 10：旧回执家长确认期限基准
- [x] 缺少 parentDeadlineAt 时优先按 releasedAt + 48h；旧版无 releasedAt 才按 submittedAt + 48h。
- [x] 修复 admin、teacher、student、autoConfirm 四套后端消课流程及自动候选筛选。
- [x] 修复管理员、学员端倒计时，增加精确时间边界测试。

### Task 11：管理员关联教师资料的运营隔离
- [x] 真实管理员账号关联的教师档案不进入普通教师列表、课时包、课程和教师内部资料运营统计。
- [x] 保留管理员账号及其关联教师档案原始数据，不执行标记或删除。
- [x] 新增关联隔离测试。

## 当前未完成的验收项（不可因 CI 通过而关闭）
- [ ] 独立 staging 环境及真实 CloudBase 身份端到端联调。
- [ ] 微信开发者工具编译与三角色真机回归。
- [ ] 视频实际播放、XLSX 下载/打开、筛选准确性设备验证。
- [ ] 示例数据预览/清理在隔离环境验证，确认真实关联阻断。
- [ ] 试课/赠课/正课额度、并发、回执修改/追回/作废/冲正等全流程隔离集成测试。
- [ ] 全站视觉统一、窄屏、键盘、长备注和底部导航设备验收。
- [ ] 最终微信项目完整归档及 SHA256 清单。

最新云端 CI（提交 f5b13d1b73380f6f77b45c2077fc19b3f05761de）：145/145 Node 测试通过，0失败、0跳过；JS语法、37 JSON、16 WXML检查通过；五个自包含云函数部署包构建成功。此证据不等于产品上线验收。

### Task 12：教师回执编辑入口状态保护
- [x] 仅 confirmed、revision_required 状态显示教师回执编辑入口。
- [x] onOpenLog 和 onSubmitLog 双重校验状态，拒绝过期或不允许的编辑请求。
- [x] teacherReceiptUI.test.js 覆盖按钮、打开编辑器和提交处理器。

### Task 13：完整项目交付归档
- [x] CI 打包完整微信项目源码 ZIP，检查包含 project.config.json，排除安装后的 node_modules。
- [x] 与五个自包含 CloudBase 云函数 ZIP 一起上传交付 Artifact。
- [x] 最新 Run 52107456783：147/147 Node 测试通过；JS语法、37 JSON、16 WXML检查通过；源码和五个云函数包均打包成功。
- [ ] 微信开发者工具编译、隔离环境联调、三角色真机验收仍未完成；不得部署生产。

最新交付候选 Artifact：17975372974，SHA256 b6a65ea299c126d81999e8eb19bbb250121d9e26580e0dceebd93f03bb25a55a，有效期至2027-01-10。

### Task 14：统一家长确认期限与前端确认门禁
- [x] 新增共享 parentDeadline 工具，处理显式截止时间、releasedAt 旧版回退及无效时间戳。
- [x] 学员端显示按钮、打开确认弹窗前和弹窗返回后均检查期限；管理员/学员倒计时统一。
- [x] 覆盖精确48小时边界、旧版时间戳回退和页面接线测试。

### Task 15：管理员 XLSX 下载打开链路
- [x] 模拟真实 Page/wx 调用管理员导出处理器，验证筛选参数、云文件下载、wx.openDocument(xlsx)。
- [x] 最新 CI Run 52107678413：152/152 Node 测试通过，0失败、0跳过；37 JSON、16 WXML、JS语法通过。
- [x] 完整微信项目源码 ZIP 与五个自包含云函数 ZIP 均打包并上传。

最新候选 Artifact：17975551245，SHA256 b036bf05ffec1824992da82a65224026bddd59a31692ca4908aa8b311680f296，有效期至2027-01-10。

### Task 16：补齐教师公开展示档案字段
- [x] 教师可自主编辑最高学历、学位、教学经历、教学特长，并保存到教师档案。
- [x] 学员端公开详情展示上述字段；管理员教师详情弹窗同步展示公开资料。
- [x] 公共序列化器只输出公开资料，不暴露内部评级、审核状态、教师赠课额度。
- [x] 管理员教师赠课额度与历史统一以 teachers 档案为数据源。
- [x] 最新 CI Run 52108188278：155/155 Node 测试通过，0失败、0跳过；37 JSON、16 WXML、JS语法通过；完整项目与五个云函数包归档成功。

最新候选 Artifact：17976095170，SHA256 173f391517ff028091e0d940f24f5d3f6f76b3e907133547291fcd1d725f0933，有效期至2027-01-10。

### Task 17：教师赠课回执幂等与重复点击保护
- [x] 教师赠课请求使用唯一 requestId，后端以 booking 文档 ID 保证同一请求重试返回同一回执。
- [x] 事务中原子完成重复请求检查、真实学员/教师核验、回执与版本写入、额度扣减及消费历史。
- [x] 前端提交中禁用按钮并阻止切换/关闭，网络重试保留同一 requestId。
- [x] 同一 requestId 绑定不同学员/教师时拒绝。
- [x] 最新 CI Run 52108606164：160/160 Node 测试通过，0失败、0跳过；37 JSON、16 WXML、JS语法通过；完整项目及五个云函数包归档成功。

最新候选 Artifact：17976200659，SHA256 def244856b5e510388b060b526300c8fc3119733dd2c5586d669120adcceb6fa，有效期至2027-01-10。
