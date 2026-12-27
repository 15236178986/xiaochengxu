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
- 兼容线上旧版后端的单视频字段 `videoUrl/videoTitle/videoCode/videoDuration/videoCoverUrl`；当后端尚未返回 `portfolioVideos[]` 时，前端会生成一条旧版作品集记录，避免旧视频在新版页面消失。
- 新增行为测试覆盖云文件 URL、MP4/HLS、第三方链接和临时 URL 缺失。

**边界：** GitHub CI 不能替代微信开发者工具和真机播放验证；实际播放还需检查文件编码、平台支持、域名策略及网络环境。

### 2. 家长 48 小时确认窗口的旧记录回退基准错误

新版回执流程在管理员放行时写入 `releasedAt`，家长确认期限应为 `releasedAt + 48h`。旧记录缺少 `parentDeadlineAt` 时，原先多个流程和页面都错误地回退到 `submittedAt + 48h`，会导致管理员较晚审核时家长确认窗口被提前截断，甚至前台倒计时与自动消课时间不一致。

**修复：**
- `autoConfirm/deadlines.js` 对 `parentDeadlineAt` 优先使用 `releasedAt`，缺少 release 时间才回退 `submittedAt`。
- admin、teacher、student、autoConfirm 四份 `lessonFlow.complete` 统一使用相同回退基准。
- 管理端和学员端课程列表倒计时统一使用 `releasedAt || submittedAt`。
- 增加跨四份流程的边界测试：教师提交后超过 48 小时但管理员刚放行未满 48 小时时，家长仍可确认，自动消课不得提前执行；放行满 48 小时后自动消课才允许执行。

### 3. 教师端回执编辑入口与后端状态守卫不一致

后端只允许 `confirmed` 和 `revision_required` 状态提交/修改回执，但教师端原页面仍对 `pending_review`、`pending_parent_confirm`、`pending_confirm` 显示“提交/修改回执”按钮。教师会进入编辑器并提交必然被后端拒绝的请求。

**修复：**
- WXML 仅对 `confirmed` / `revision_required` 显示编辑入口。
- `onOpenLog` 和 `onSubmitLog` 双重检查状态，阻止过期页面状态或直接调用。
- 新增 UI 状态与 JS handler 守卫测试。

### 4. 管理员云函数缺少分页读取函数
`cloudfunctions/admin/index.js` 在总览、课程列表、回执版本和 XLSX/CSV 导出等路径调用 `getAllRows()`，但文件既未定义该函数，也未导入它。该路径会在运行时触发 `ReferenceError`。原测试没有调用云函数入口，未能发现。

**修复：**
- 新增 `cloudfunctions/admin/paginatedRows.js`。
- 分页读取返回统一的 `{ data: rows }` 结构，兼容现有调用方。
- 将管理员云函数中的集合读取全部改为显式调用 `getAllRows(db, collectionName, where)`。
- 新增 235 条跨页读取行为测试及 admin/index.js 接线测试。

## 线上实际部署源码核对（只读）

通过 CloudBase `getFunctionDetail` 读取了线上五个云函数的 `CodeInfo`，并与审计分支源码直接比较。五个线上函数均显示 Active/Available，但源码不是当前整改分支版本：

| 云函数 | 线上运行时 / 修改时间（北京时间） | 线上源码缺失的关键标记 |
|---|---|---|
| admin | Nodejs20.19 / 2026-12-27 01:44:45 | 没有 `./demoData`、`exportXlsx`、`isDemoRecord` |
| teacher | Nodejs20.19 / 2026-12-27 01:40:34 | 没有 `portfolioVideos`、`isDemoRecord` |
| student | Nodejs20.19 / 2026-12-27 01:15:49 | 没有 `portfolioVideos`、`teacherProfileSerializer`、`isDemoRecord` |
| auth | Nodejs20.19 / 2026-12-27 01:16:40 | 没有 `isDemoRecord` / 示例标记隔离逻辑 |
| autoConfirm | Nodejs20.19 / 2026-12-27 01:10:49 | 没有 `isDemoRecord` 和操作数据关联过滤 |

说明：线上 teacher/admin 已有部分旧功能（例如 teacherGiftQuota 字段），不能据此推断新版资料、示例隔离和消课流程已部署。线上源码与分支源码不是同一版本；Active 只代表函数当前可用，不代表接口契约一致。上述核对只读，没有部署或修改生产函数。

### 前后端 action 与字段契约差异

将当前前端调用的 action 与线上 `CodeInfo` 中的 action 处理分支逐项比对，发现：

- 管理端前端调用的 `exportXlsx`、`listDemoData`、`previewDeleteDemoData`、`tagKnownDemoRecords`、`deleteDemoData`，线上 admin 均没有对应处理分支。当前页面点击这些功能会得到未知操作/失败响应。
- 教师端 `updateProfile` action 在线上存在，但线上代码没有 `portfolioImages` / `portfolioVideos` 字段处理；多媒体编辑表单提交后无法按新版结构持久化。
- 学员端 `getTeacherDetail` action 在线上存在，但线上代码没有 `teacherProfileSerializer` / `portfolioVideos`；当前页面依赖多视频数组，旧后端只返回单视频字段，导致视频列表为空。
- auth 的 `login` / `redeemInviteCode` action 在线上存在，但旧版创建账号逻辑未写 `isDemo:false`、`dataOrigin:'real'`。
- autoConfirm 线上代码有期限字段处理，但没有整改版的示例数据候选过滤与关联所有权校验。

因此不是简单“前端调用了不存在的云函数名”，而是更隐蔽的**同名 action、参数字段和返回结构不兼容**。仅检查 action 名称是否存在，仍不足以证明接口适配。

## CI 与测试证据

- 已修正 `.github/workflows/ci-qingban.yml`，使审计分支也能触发工作流；此前工作流仅监听旧整改分支。
- 在提交 `d9e19f94e25a5fcfc9930de1ed813174c080ad2d` 上，Actions Run `52107456783` 完成，结论 success。
- 最新运行：147 项测试全部通过；JavaScript 语法检查通过；JSON/WXML 结构检查通过；五个 CloudBase 云函数部署 ZIP 和完整微信项目源码归档均构建并上传成功。
- 构建产物：Artifact `17975372974`（包含五个云函数包和完整项目源码归档）。
- 测试包含：视频 URL 解析、端内播放器与旧版单视频兼容；前后端 action 名称契约；教师公开资料更新 handler；学员教师详情 handler 的公开字段隔离；管理员分页读取与 getDashboard handler；24/48 小时边界、放行后家长窗口、重复提交回执状态守卫、教师回执编辑入口与后端状态一致性。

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

## 第二轮业务状态机审计与修复（CI Run 294）

在补充状态机回归测试后，又定位并修复以下问题：

### 1. 教师重复提交会重置审核时限

**复现：** admin、teacher、student 三套 lessonFlow.submit() 均曾允许在 pending_review、pending_parent_confirm、pending_confirm 状态再次提交。这样会覆盖当前回执、增加版本并重启24小时审核时钟，已放行的家长确认也可能被重新打回审核。

**修复：** 四份 lessonFlow（admin、teacher、student、autoConfirm）统一只允许 confirmed 首次提交或 revision_required 驳回后修改重提。新增三种阻断状态在三套业务入口中的回归用例；CI 曾先得到9项预期失败（RED），修复后通过。

### 2. 旧记录的48小时家长确认期限起算点错误

**复现：** 对没有显式 parentDeadlineAt 的旧记录，后端原先按 submittedAt + 48h 计算。若管理员在提交后较晚才放行，系统可能早于放行后48小时自动消课。前端管理员和学员倒计时也使用同一错误基准。

**修复：**
- 缺少显式 parentDeadlineAt 时，优先按 releasedAt + 48h 计算；只有旧版记录没有 releasedAt 时才回退到 submittedAt + 48h。
- 修复 admin、teacher、student、autoConfirm 四套 lessonFlow 的手动确认/自动确认二次校验。
- 修复 autoConfirm 候选筛选器及管理员、学员端倒计时。
- 新增精确到48小时边界的回归测试，覆盖四套 lessonFlow、自动消课和页面倒计时。

### 3. 管理员关联教师档案混入普通教师运营统计

**复现：** 真实管理员账号关联了教师档案时，旧的运营过滤器只排除示例教师，没有排除 users.role === 'admin' 对应的 teacherId。该档案及其关联课时包、课程、内部档案可能混入普通教师列表和业务统计。

**修复：** 运营视图从管理员账号的 teacherId 建立排除集合，并同步过滤其关联课时包、课程和内部档案。此操作仅影响运营查询结果，不修改、不删除管理员账号或其教师关联档案。新增关联隔离测试。

## 最新 CI 证据

- 分支提交：f5b13d1b73380f6f77b45c2077fc19b3f05761de
- GitHub Actions Run：52107010722，结论 success。
- Node 测试：145 项通过，0 失败，0 跳过。
- JavaScript 语法检查通过；37 份 JSON 解析通过；16 份 WXML 结构检查通过。
- 五个自包含 CloudBase 云函数 ZIP 构建及上传通过。
- Artifact：17974673011；SHA256：b0d09454fe8e93361d95849792a45397fb4a7ba78258c53b766bc73ecd356258；有效期至 2027-01-10。

**重要边界：** 这些是 GitHub 云端自动化测试与构建证据，不是微信开发者工具编译、真实微信身份联调或真机验收。当前仍无已确认的独立 staging 环境；没有部署生产云函数、修改生产数据库或发布小程序。

## 第三轮教师端交互修复与完整源码归档

进一步复核教师回执界面时发现：虽然后端已拒绝待审核/待家长确认状态的重复提交，但教师页面仍显示“提交/修改回执”按钮，且 onOpenLog/onSubmitLog 没有前端状态校验。现已：
- 只在 confirmed、revision_required 两种状态显示回执编辑入口。
- onOpenLog 和 onSubmitLog 均校验当前课程状态，不符合时提示“当前状态不可提交或修改回执”并停止操作。
- 新增 teacherReceiptUI.test.js 覆盖按钮条件、编辑入口和提交处理器。

同时，CI 现在会在同一交付 Artifact 中打包：
- 完整微信小程序项目源码 ZIP（包含 project.config.json；排除安装后的 node_modules）。
- auth、student、teacher、admin、autoConfirm 五个自包含 CloudBase 云函数 ZIP。

最新 CI（Run 52107456783，提交 d9e19f94e25a5fcfc9930de1ed813174c080ad2d）：
- 147 项 Node 测试通过，0 失败、0 跳过。
- JavaScript 语法检查通过；37 JSON、16 WXML 检查通过。
- 五个云函数 ZIP 构建成功；完整小程序源码 ZIP 打包成功并验证包含 project.config.json；交付 Artifact 上传成功。
- Artifact ID：17975372974
- Artifact SHA256：b6a65ea299c126d81999e8eb19bbb250121d9e26580e0dceebd93f03bb25a55a
- Artifact 有效期至 2027-01-10。

该 Artifact 是审计候选交付包，不代表微信开发者工具编译、真实 CloudBase 联调、真机验收或生产部署已完成。

## 第四轮：统一家长确认期限与 XLSX 前端下载链路验证

- 新增 miniprogram/utils/parentDeadline.js，统一处理显式 parentDeadlineAt、旧记录 releasedAt + 48h、无 releasedAt 时 submittedAt + 48h，以及无效时间戳 fail-closed。
- 学员端在显示确认按钮前检查期限；点击后弹窗返回时再次检查，防止用户停留在确认弹窗期间越过截止时间。
- 学员页 WXML 仅在 canConfirm 为 true 时显示确认按钮；管理员和学员倒计时统一使用共享期限函数。
- 新增 parentDeadlineConsistency.test.js，覆盖显式期限优先、放行时间基准、旧版回退、无效时间戳、精确截止边界和页面接线。
- 新增 adminExportUI.test.js，使用模拟 Page/wx 环境实际调用管理员导出处理器，核对当前筛选参数传给 exportXlsx、返回云文件 ID 被下载、临时文件以 xlsx 类型交给 wx.openDocument 打开。

最新 CI Run 52107678413（提交 baf51dc1efa3e713755c025f60d04a90f5a0371c）：
- 152 项 Node 测试通过，0失败、0跳过。
- JS语法检查通过；37 JSON、16 WXML检查通过。
- 五个自包含云函数包构建成功；完整微信项目源码 ZIP 包装成功并验证包含 project.config.json。
- Artifact ID：17975551245；SHA256：b036bf05ffec1824992da82a65224026bddd59a31692ca4908aa8b311680f296；有效期至2027-01-10。

该轮增加了导出前端的模拟交互测试，但仍未在真实微信客户端验证下载权限、系统文档打开行为或手机端显示。

## 第五轮：补齐教师公开档案字段与管理端详情

审查教师资料编辑器时发现，原界面虽有院校背景、年级阶段、教学风格、科目和年级，但没有独立的最高学历、学位、教学经历、教学特长字段。现已贯通：
- 教师端编辑器新增最高学历、学位、教学经历、教学特长；保存到 teachers 档案。
- student/teacherProfileSerializer 仅输出安全公开字段，保留旧版 bio 作为教学风格兼容字段，不输出内部评级、教师赠课额度和审核状态。
- 学员教师详情新增教育背景、教学经历和教学特长展示。
- 管理员教师详情弹窗新增公开展示资料区，内部评估/赠课额度仍分区显示。
- admin getDashboard 的教师赠课额度和历史以 teachers 档案为唯一来源，与管理员发放和教师消耗逻辑一致。
- 新增 teacherPublicProfileFields.test.js 和管理员仪表盘赠课额度回归测试。

最新 CI Run 52108188278（提交 055720f1ac53472a0f603481c8746245789d6df0）：
- 155 项 Node 测试通过，0失败、0跳过。
- JS语法检查通过；37 JSON、16 WXML检查通过。
- 五个自包含云函数 ZIP、完整微信项目源码 ZIP 均构建并上传成功。
- Artifact ID：17976095170；SHA256：173f391517ff028091e0d940f24f5d3f6f76b3e907133547291fcd1d725f0933；有效期至2027-01-10。

仍未完成真实微信开发者工具编译、独立环境三角色联调和真机验证；未部署生产。

## 第六轮：教师赠课提交幂等保护

发现教师提交老师赠课时，前端连续点击或网络超时后重试，可能创建多条赠课回执并重复扣减额度。现已：
- 前端每次打开赠课回执生成 requestId；提交期间禁用按钮，并阻止切换/关闭表单。
- 后端要求有效 requestId，并将 requestId 作为 bookings 文档 ID，在事务中先查重；相同教师、相同学员的重复请求返回原 bookingId，不再创建版本、不再扣额度、不再写消费历史。
- requestId 被不同教师或学员复用时拒绝。
- 在同一事务中重新核验学员和教师档案、写入回执、版本记录并扣减额度/追加历史，避免中间状态。
- teacher/index.js 数据库初始化启用 throwOnNotFound:false，使首次幂等键查询能安全返回空记录；CloudBase 事务支持 doc.get/set 操作。

新增 teacherGiftIdempotency.test.js 覆盖同请求重试只创建一条课程、只扣一次额度、只写一次版本/消费历史，以及不同学员复用请求 ID 被拒绝；同时覆盖前端 requestId 与提交锁。

最新 CI Run 52108606164（提交 223ce5fd859c9513efe98be8aa18e78a03dd642f）：
- 160 项 Node 测试通过，0失败、0跳过。
- JS语法检查通过；37 JSON、16 WXML检查通过。
- 五个自包含云函数包及完整微信项目源码 ZIP 构建、上传成功。
- Artifact ID：17976200659；SHA256：def244856b5e510388b060b526300c8fc3119733dd2c5586d669120adcceb6fa；有效期至2027-01-10。

该幂等逻辑尚未在真实 CloudBase staging 环境做并发压测；生产环境未部署。
