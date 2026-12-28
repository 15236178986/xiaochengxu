# 示例/真实数据全局模式隔离实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 在管理端建立全局 real/demo 数据模式；让管理员可用示例数据验证三端功能，同时从前后端保证示例与真实数据彻底隔离。

**Architecture:** 增加 app 级 dataMode，统一由 callCloud 传递；管理端所有页面共享模式切换组件。云函数以服务端记录标记和关联关系验证模式。real 模式教师/学生预览只读；demo 模式可写但只能写 demo。数据管理中心固定 real。

**Spec:** docs/superpowers/specs/2026-12-28-global-demo-real-data-mode-design.md

## 全局约束

- 不把 isRealAdmin、previewRole 与 dataMode 混为一谈。
- dataMode 缺失时默认 real；非法值必须拒绝，不能静默回退。
- 前端传参不能代替后端校验。
- unclassified 数据不自动并入 real 或 demo。
- 数据管理中心固定管理 real 数据。
- 不进行真实业务数据破坏性测试；不部署生产云函数。
- 所有新写入记录必须显式标记 isDemo/dataOrigin。
- 关联记录必须同模式，禁止跨模式引用。

## 安全执行顺序

**必须先完成后端鉴权，再开放前端全局模式切换。** 不得先上线一个能够切换 dataMode、但云函数仍按旧逻辑读写的前端入口。以下 Task 2 必须完成并通过负向测试后，才允许执行 Task 3 的可见模式切换入口。

## Task 1：模式隔离纯函数与测试（已完成）

**Files:**
- Modify: cloudfunctions/admin/demoData.js
- Modify: cloudfunctions/student/dataIsolation.js
- Modify: cloudfunctions/teacher/dataIsolation.js
- Create: tests/dataModeIsolation.test.js

- [x] 为 real/demo/unclassified 过滤、关联记录归属、跨模式拒绝建立测试。
- [x] 先运行测试确认因缺少 demo operational filtering / mode assertions 而失败（RED：7项测试均因新函数不存在而失败）。
- [x] 实现 admin、student、teacher 三处纯函数过滤能力；real 只收显式双标记记录，demo 可收示例标记或安全关联的旧记录，并拒绝显式 real 标记的交叉引用。
- [x] 增加交叉引用、缺失标记、关联对象不完整、身份角色不匹配的负向测试。

**本地隔离副本执行结果：**
- 定向测试：7/7通过。
- 全量 Node 测试：215/215通过，0 failed，0 skipped。
- 项目 JS 语法检查通过。
- 37份 JSON 解析通过。

**验证边界：** 上述测试是在本地隔离副本上完成；该副本基于 PR #4 Actions 源码归档，并叠加本地 PR #5/#6相关改动。PR #9远端分支没有触发 GitHub Actions，且远端文件 blob 未与本地副本逐文件完全匹配，因此不得声称 PR #9 远端提交已通过同一套完整测试。后续应在安全的可复现构建环境中对精确远端提交重跑。

## Task 2：管理员预览身份选择与后端鉴权

**Files:**
- Modify: cloudfunctions/student/index.js
- Modify: cloudfunctions/teacher/index.js
- Modify: cloudfunctions/admin/index.js
- Modify: cloudfunctions/admin/operationalGuard.js
- Modify: miniprogram/pages/admin/dashboard/*
- Modify: miniprogram/pages/admin/examples/*

- [x] real 模式只允许选择 real 教师/学生；预览只读。
- [x] demo 模式只允许选择 demo 教师/学生；当前管理员学生/教师预览仍只读，写操作尚未开放。
- [ ] 建立明确的目标身份选择交互；不自动回退到真实账号。
- [x] 学生/教师管理员预览入口每次请求重新校验目标账号、教师档案和关联关系；主要读取列表按模式过滤。
- [x] 已覆盖预览身份跨模式、教师账号绑定不一致、非法 dataMode 的拒绝测试；管理端写入尚待全量覆盖。
- [ ] 回执版本、操作记录、邀请码等关联对象及所有写入仍需逐项覆盖。

**Task 2 已完成的子项：** 管理员预览身份解析及学生/教师端主要读取路径的模式过滤已接入；管理员总览、课程预约列表和 CSV/XLSX 导出也已接入同一 real/demo 过滤函数。学生/教师管理员预览目前保持只读，demo 写操作尚未开放。\n\n**Ruling:** demo 模式的 `canWrite` 仅表示模式策略允许；在 Task 5 对所有业务写入、关联记录和自动消课完成模式化改造之前，学生/教师管理员预览入口继续保持只读。原因是当前写操作仍有多处硬编码 real 标记与拒绝 demo 关联数据；提前开放会导致真实/示例混写。代价是 demo 三端完整操作暂缓到 Task 5。\n\n**Task 2 / Task 4 读取子项验证结果（2026-12-28）：** GitHub Actions run `52240024717`，commit `7712ee3546cc5660067ef446e445cef259394ab8`；Node 测试 `238/238` 通过，JS 语法检查通过，JSON/WXML 结构检查通过。后续新增回执版本模式校验、demo 管理写操作失败关闭后，Actions run `52240361400`，commit `fceb590c9e2efde539ee70a0eefeae914fffd0f4`；Node 测试 `242/242` 通过，JS 语法检查通过，JSON/WXML 结构检查通过。测试覆盖学生/教师预览身份、主要列表、管理员总览、课程列表、CSV/XLSX 导出模式过滤及非法模式拒绝。该结果只证明当前自动化测试覆盖的行为，不替代真机三端验收或云端验证。\n\n**Task 4 状态：部分完成。** 当前已覆盖 getDashboard、listLessonBookings、listLessonLogVersions、exportCsv、exportXlsx。`listLessonLogVersions` 先验证预约属于当前模式，再过滤回执版本；real 仅接收显式 real 版本，demo 可接收明确 demo 或关联 demo 预约的旧版本。所有当前管理端业务写动作在 `dataMode=demo` 时均失败关闭（示例数据标记/清理维护动作除外），防止误写真实数据；real 模式下课时包/教师/学生等已有 operational guard，回执审核/追回/作废/更正增加预约模式校验。尚未完成 demo 写入支持，其他管理端列表/详情/操作记录等仍需逐项接入 dataMode。\n\n## Task 3：全局 dataMode 与管理端入口

**Files:**
- Modify: miniprogram/app.js
- Modify: miniprogram/utils/api.js
- Create: miniprogram/components/admin-data-mode-switch/*
- Modify: all miniprogram/pages/admin/* page JSON/WXML/JS that need shared mode state

- [ ] 默认 real，跨页面保存；登出清除并回到 real。
- [ ] 所有管理端页面共享同一模式状态；切换后页面重新加载。
- [ ] 切换模式时清空 previewTeacherId/previewStudentId，避免跨模式身份复用。
- [ ] 模式入口显示当前模式，且不与管理端/教师端/学生端角色切换混淆。
- [ ] 只有 Task 2 后端鉴权通过后，才允许显示并启用该切换入口。

## Task 4：管理端查询、操作与导出按模式隔离

**Files:**
- Modify: cloudfunctions/admin/index.js
- Modify: 管理端教师、学生、课时包、预约、邀请码等页面
- Modify: cloudfunctions/admin/exportXlsx.js 和其他导出路径

- [ ] getDashboard、所有列表、详情、统计、写操作和导出均按 dataMode 选择集合。
- [ ] demo 写操作写入 isDemo:true/dataOrigin:'demo'；real 写操作写入 isDemo:false/dataOrigin:'real'。
- [ ] 数据管理中心 API 固定 scope=real，不能由客户端传 demo 绕过。

## Task 5：学生/教师端示例模式完整业务链

**Files:**
- Modify: cloudfunctions/student/index.js
- Modify: cloudfunctions/teacher/index.js
- Modify: lessonFlow 及创建预约、课时包、回执版本的辅助逻辑
- Modify: student/teacher preview pages

- [ ] demo 模式 listTeachers 只显示 demo 教师。
- [ ] demo 学员可在 demo 模式预约；新 booking 和权益记录均标记 demo。
- [ ] demo 教师可接课、改期、提交回执；booking 与 lesson_log_versions 保持 demo。
- [ ] demo 管理员可审核/追回/作废/更正；课时包余额与操作记录只修改 demo。
- [ ] real 模式预览端所有写入口继续被前后端拒绝。

## Task 6：自动消课、导出和安全回归

**Files:**
- Modify: autoConfirm and related tests if required
- Modify: XLSX/CSV export tests
- Create/Modify: end-to-end isolated fixtures

- [ ] 自动消课不依赖 UI dataMode，逐条按记录模式及关联数据安全处理。
- [ ] 测试 demo 导出只含 demo，real 导出只含 real，unclassified 不进入两者。
- [ ] 测试跨模式关联、错误身份、绕过前端直接调用云函数等负向路径。
- [ ] 全量 Node 测试、JS 语法、JSON、WXML 结构检查通过。
- [ ] 未取得云端认证状态前不查询或写入真实云环境。

## 完成边界

只有全局入口、身份选择、前后端隔离、三端 demo 写入、real 只读预览、导出和自动消课全部通过对应测试后，才可标记本阶段“已通过指定自动化测试”。真机三端验收与生产部署仍需单独进行。


## Wave 6：自动审核放行与自动消课模式隔离（PR #10，部分完成）

**分支：** `qb-pr4-wave6-autoconfirm-mode-20261228`  
**PR：** https://github.com/15236178986/xiaochengxu/pull/10  
**验证提交：** `fd5c8d4ffd6d8833056bce6ab70d5144859c091d`

- [x] 新增 `autoConfirm/dataIsolation.js`：按预约自身显式标记解析 real/demo；未分类预约不进入任何自动处理队列。
- [x] 校验预约、学员、教师档案、教师所属账号、课时包之间的模式归属和对象关联；real 记录要求双标记明确为 real；demo 的旧课时包/教师档案仅在已验证 demo 身份链成立且没有 real 冲突标记时允许关联。
- [x] 自动任务读取相关身份与课时包后，分别构建 real/demo 候选队列。
- [x] 自动审核放行与自动消课调用将预约模式传入事务层；事务层再次校验 booking、student、teacher、teacher owner、package，避免只依赖任务入口过滤。
- [x] 新增测试覆盖 real/demo 分流、未分类排除、跨模式学生/课时包拒绝、demo 旧课时包可信关联，以及自动任务和事务层的模式参数传递。
- [x] 更新过时的静态断言，改为验证新模式过滤入口与事务层校验。

**TDD/验证记录：**
- RED：初始测试因 `autoConfirm/dataIsolation.js` 尚不存在而失败，失败原因与预期一致。
- 中间验证曾发现两项旧静态测试仍要求旧的 `isDemoRecord/filterOperationalCandidates` 结构；已根据新实现更新断言。随后又修正一项测试对教师侧共享守卫导入形式的遗漏。
- GitHub Actions run `52242173866`，验证提交 `fd5c8d4ffd6d8833056bce6ab70d5144859c091d`：Node 测试 `248/248` 通过，0 failed、0 skipped；JS 语法检查通过；JSON/WXML 结构检查通过。

**未完成边界：**
- 以上是自动化测试，不是 CloudBase 环境运行、定时触发器真实执行或真机验收。
- 学生、教师、管理员各自的业务 `lessonFlow` 仍需后续按 dataMode 改造，demo 预约、提交回执、审核、追回、作废、更正及课时余额变更仍未开放。
- 自动消课与回执版本、操作记录、课时包余额的端到端 demo/real 交易测试仍需补齐。
- CloudBase 认证状态入口本轮仍未在工具目录中出现，因此没有进行云端查询或部署。

**状态：** 自动消课候选隔离与事务层模式校验已通过指定 CI；整个 Task 5/Task 6 仍未完成，不得启用全局模式切换，不得宣称示例/真实模式全链路完成。


## Wave 6 增量：三端回执/消课事务拒绝未分类记录（2026-12-28）

**本轮代码提交：** `c950911604426d4d0f1cbdc7aa75581b0d0063d0`  
**GitHub Actions：** [run 52242991630](https://github.com/15236178986/xiaochengxu/actions/runs/52242991630)

- [x] 管理端 `operationalGuard` 增加 `isExplicitRealRecord`，必须同时满足 `isDemo=false` 与 `dataOrigin=real`。
- [x] 管理端 `lessonFlow` 的预约、学员、教师档案、教师账号、课时包事务关联全部要求明确真实标记并校验归属。
- [x] 教师端 `lessonFlow` 使用 `isRecordForMode(record, 'real')`，对上述关联对象执行同样的显式真实标记和归属校验。
- [x] 学生端 `lessonFlow` 使用本函数部署包内的 `dataIsolation` 模式守卫，对上述关联对象执行同样的显式真实标记和归属校验。
- [x] 新增 `tests/lessonFlowRealModeGuard.test.js`，覆盖显式真实标记、部分/冲突标记、三端关联对象守卫及未分类记录失败关闭。
- [x] 更新既有静态测试断言，明确要求新守卫而不再强制旧的“仅排除 demo”检查。

**TDD/验证记录：**
- 第一次 CI 暴露三处既有静态测试仍依赖旧导入/旧守卫断言；未回避失败，逐一更新为检查新的显式真实模式守卫。
- GitHub Actions run `52242991630`，提交 `c950911604426d4d0f1cbdc7aa75581b0d0063d0`：Node 测试 `252/252` 通过，0 failed、0 skipped；JavaScript 语法检查通过；JSON/WXML 结构检查通过。

**重要边界：**
- 这是安全收紧：三端当前 lessonFlow 仍只允许 real 模式；未分类、demo 或冲突标记均拒绝。尚未实现 lessonFlow 的 demo 写入参数、demo 版本/操作记录/课时余额变更。
- 这可能使尚未完成显式真实标记的数据记录无法继续走回执/消课流程。不能在未盘点并安全迁移存量数据前放宽守卫；本轮没有对真实数据执行迁移。
- 教师端预约接单/拒绝/改期、学生端预约取消等非 lessonFlow 写路径仍需单独审查和模式化；本轮不能视为三端全部写入已隔离。
- CloudBase 认证状态入口仍不可用；没有进行环境查询、数据迁移、云函数部署或真机操作。

**状态：** 三端 lessonFlow 的 real-only 事务守卫通过自动化测试；demo 全链路仍未实现。全局模式切换继续保持未开放。


## Wave 6 增量：教师/学生真实模式身份与列表读取隔离（2026-12-28）

**代码验证提交：** `d3a798d76190bb352f17b8d2b04025c47ed08511`  
**GitHub Actions：** [run 52243559233](https://github.com/15236178986/xiaochengxu/actions/runs/52243559233)

- [x] 教师工作台认证要求教师账号和教师档案均明确标记为 real。
- [x] 教师工作台学生、课时包、预约列表过滤要求显式真实标记；课时包和预约必须关联到当前可见真实学员/课时包。
- [x] 学生工作台认证要求学生账号明确标记为 real；管理员预览仍通过独立的目标模式校验。
- [x] 学生教师广场/教师详情要求教师档案和教师所属账号均明确标记为 real。
- [x] 学生课时包、预约列表以及教师详情中的可用课时包过滤未分类、demo、冲突标记记录。
- [x] 新增测试覆盖教师/学生列表过滤、教师公开资料、身份认证、部分/冲突标记排除。
- [x] 测试夹具更新为显式真实标记；旧测试曾将 `isDemo=true,dataOrigin=real` 冲突记录视为 real，已修正为拒绝该冲突记录。

**验证记录：**
- 期间 CI 发现旧测试夹具缺少真实标记，以及冲突标记记录的旧预期；已更新测试夹具和预期。
- GitHub Actions run `52243559233`：Node 测试 `254/254` 通过，0 failed、0 skipped；JavaScript 语法检查通过；JSON/WXML 结构检查通过。

**未完成边界：**
- 教师端预约接单、拒绝、改期、结单、赠课预约等写操作，以及学生端预约、取消和各类权益扣减/返还写操作，仍需逐项检查模式归属与关联记录，并补充写入标记及事务测试。
- 管理端非回执写操作、其余管理列表/详情/统计/操作记录和数据管理中心仍未全部完成模式隔离。
- 严格真实标记会隐藏/拒绝未分类存量记录。未盘点、未验证关联、未获授权前不对生产数据做自动补标或迁移。
- 尚未完成 demo 模式写路径；当前教师/学生管理员预览仍不可写。


## Wave 6 增量：学生预约写入/取消、教师预约处理与赠课写入隔离（2026-12-28）

**代码验证提交：** `fe2c77df284c77155fe17c891a923a3526d129bb`  
**GitHub Actions：** [run 52244285920](https://github.com/15236178986/xiaochengxu/actions/runs/52244285920)

- [x] 学生端新增事务级 `assertRealStudent` / `assertRealTeacher`，在试课预约、管理赠课预约、正课预约中重新验证真实学员、教师档案和教师所属账号。
- [x] 正课预约要求课时包具有显式 real 标记，并核对学员、教师归属；新预约记录继续写入 `isDemo=false,dataOrigin=real`。
- [x] 学生取消预约要求预约、学员、教师档案、教师账号和正课课时包均明确属于 real；权益退回前再次验证学员真实标记。
- [x] 教师端新增事务级真实学员/教师关联守卫；课时包结单申请、教师接单/拒绝/改期、赠课回执提交均核验真实归属。
- [x] 教师赠课幂等复用路径也校验已有预约必须明确属于 real，拒绝复用 demo/未分类预约ID，避免跨模式碰撞。
- [x] 新增/更新测试覆盖学生预约与取消、教师接单/拒绝/改期、结单申请、赠课回执及跨模式幂等ID拒绝。

**TDD/验证记录：**
- 第一轮 CI 暴露旧静态断言仍要求“仅排除 demo”的检查方式，以及教师赠课事务测试缺少教师账号关联模拟；已按真实事务守卫更新测试。
- GitHub Actions run `52244285920`，提交 `fe2c77df284c77155fe17c891a923a3526d129bb`：Node 测试 `257/257` 通过，0 failed、0 skipped；JavaScript 语法检查通过；JSON/WXML 结构检查通过。

**未完成边界：**
- 学生端试课/赠课预约及取消的其他关联副作用仍需全量回归；教师端所有非回执动作仍需逐项审计，不代表所有写路径已完成。
- 管理端额度发放、教师审核、课时包增删/作废、数据管理等其他写操作仍需模式隔离。
- demo 模式业务写入仍未开放；教师/学生管理员预览继续只读。
- 未分类存量数据可能被严格守卫拒绝；未完成盘点和安全迁移前不对生产数据补标。
- 本轮未进行 CloudBase 查询、真实数据操作、云函数部署或真机验收。


## Wave 6 增量：管理端真实业务写入严格标记与回执版本归属（2026-12-28）

**代码验证提交：** `feb74ce579ea100af94eca07a8624d544572cdf4`  
**GitHub Actions：** [run 52245532111](https://github.com/15236178986/xiaochengxu/actions/runs/52245532111)

- [x] 管理端学生、教师档案、教师所属账号、课时包的 operational guard 从“仅排除示例”收紧为“必须明确属于 real”：`isDemo=false` 且 `dataOrigin=real`。
- [x] 教师档案与教师账号都必须显式 real，且账号角色和 `teacherId` 绑定一致。
- [x] 课时包续课、结单、试课额度调整、教师/管理赠课额度发放、教师审核、违规记录、用户绑定重置等复用上述严格守卫；绑定重置不再仅靠 `isDemoRecord` 判断。
- [x] 管理端和教师端 lessonFlow 创建的 legacy 回执版本、普通新回执版本、更正回执版本全部显式写入 `isDemo=false,dataOrigin=real`；学生端对应路径此前已有这些标记。
- [x] 新增/更新测试覆盖不完整标记、冲突标记、教师账号关联，以及管理端/教师端回执版本标记。

**TDD/验证记录：**
- 第一次 CI 暴露一条教师测试夹具未带 `dataOrigin=real`，已修正夹具，使关联不匹配测试真正验证关联错误。
- 第二次 CI 暴露静态测试只匹配单引号，而更正路径使用双引号；已修正测试以同时覆盖两种代码写法。
- GitHub Actions run `52245532111`，提交 `feb74ce579ea100af94eca07a8624d544572cdf4`：Node 测试 `258/258` 通过，0 failed、0 skipped；JavaScript 语法检查通过；JSON/WXML 结构检查通过。

**未完成边界：**
- 管理端 `teacher_internal` 等内部关联记录仍需核对其创建、标记、归属和更新策略；不能据此认定管理端全部业务写入均完成。
- 管理端其余列表、详情、统计、操作记录及数据管理中心仍需逐项模式隔离。
- demo 模式业务写入仍未开放；当前管理端 demo 写操作继续失败关闭。
- 未分类存量记录会被严格守卫拒绝；未完成盘点和安全迁移前不对生产数据补标。
- 未进行 CloudBase 环境查询、真实数据操作、云函数部署或真机验收。


## Wave 6 增量：教师内部资料记录隔离（2026-12-28）

**代码验证提交：** `07551a784f18bf768c9cf6d820daafd6f950fef7`  
**GitHub Actions：** [run 52245743105](https://github.com/15236178986/xiaochengxu/actions/runs/52245743105)

- [x] 新增 `assertOperationalTeacherInternal`：教师内部资料必须具有显式 real 标记，并且 `teacherId` 必须与当前教师一致。
- [x] 管理端教师审核更新内部评分/等级前先校验内部资料归属。
- [x] 管理端记录教师违规并更新内部违规历史前先校验内部资料归属。
- [x] 新增测试覆盖真实内部资料、示例内部资料、未分类内部资料和教师ID不匹配。
- [x] 新增静态接线测试，确认教师审核和违规记录两个入口都先执行内部资料守卫。

**数据依据与边界：**
- 仓库初始化文件 `db-init/teacher_internal.json` 中可见的三条示例内部资料均标记为 `isDemo=true,dataOrigin=demo`。
- 真实教师若查询到同ID的示例或未分类内部资料，现在会失败关闭，不会修改该记录。
- 本轮没有读取或修改 CloudBase 真实集合，也没有给存量内部资料补标。

**验证记录：**
- GitHub Actions run `52245743105`，提交 `07551a784f18bf768c9cf6d820daafd6f950fef7`：Node 测试 `260/260` 通过，0 failed、0 skipped；JavaScript 语法检查通过；JSON/WXML 结构检查通过。

**未完成边界：**
- 这只覆盖教师审核和违规记录两个内部资料写入口，不代表管理端所有数据类型都已隔离。
- 内部资料真实数据的初始化、创建入口及全量读取/导出仍需核查。
- 管理端其他列表、详情、统计、操作记录及数据管理中心仍需逐项模式隔离。
- demo 写路径仍未开放；未进行云端查询、真实数据操作、部署或真机验收。
