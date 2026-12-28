# PR #10 管理端全局数据模式与业务隔离审计

- 审计基线：`qb-pr4-wave6-autoconfirm-mode-20261228`
- 基线提交：`968dd316ceb405ca6160a852e2cb831760d7faa4`
- 审计日期：2026-12-28
- 范围：管理端全局 real/demo 模式、管理端写操作门禁、管理员教师/学生预览的数据模式贯通。
- 本文件是源码审计记录，不代表已实现或已通过端到端验收。

## 1. 结论摘要

1. 管理云函数接受并校验 `event.dataMode`，缺省为 `real`；`demo` 模式下，尚未完成隔离的管理写操作会被统一拒绝。
2. 当前小程序没有管理端全局 real/demo 模式状态和统一切换入口。示例数据页面的 `viewMode` 只是该页面本地状态，不能作为全局模式。
3. 管理端页面调用 admin 云函数时，没有统一注入 `dataMode`；因此这些调用落到云函数缺省的 `real` 模式。管理端教师/学生角色预览的 API 只注入预览对象 ID，没有注入 `dataMode`。
4. teacher/student 云函数已实现管理员预览模式的数据过滤与只读写操作门禁，但前端未把全局模式传到这两个云函数。现有管理员预览因此按缺省 real 模式处理，不能切换到 demo 资料进行预览。
5. 示例模式目前并非完整业务模式。管理云函数明确禁止一批尚未实现示例数据全链路隔离的写操作；这属于安全拒绝，不应误报为“示例模式功能已完成”。

## 2. 源码证据

### 2.1 管理端云函数已具备模式校验和写操作拒绝门禁

文件：`cloudfunctions/admin/index.js`

- 第53行：`dataMode` 从请求读取，未提供时默认为 `real`。
- 第54行：只接受 `real` 或 `demo`。
- 第56—62行：定义 `demoModeWriteActions`。
- 第63行：当模式为 `demo` 且操作在拒绝名单中时，返回拒绝信息，不执行写入。

当前拒绝名单：
- `auditTeacher`
- `recordViolation`
- `generateInviteCode`
- `adjustStudentQuota`
- `adjustTeacherGiftQuota`
- `adjustManagementGiftQuota`
- `correctCompletedLesson`
- `resetUserBinding`
- `assignOrRenewPackage`
- `confirmClosePackage`
- `reviewLessonLog`
- `recallLessonLog`
- `voidLessonLog`
- `updateConfig`

注意：上一轮曾把 `resetUserBinding` 与 `updateConfig` 记录为缺少 demo 门禁；本次读取完整入口后确认两者已在拒绝名单内，撤销该两项缺陷结论。后续应测试其拒绝行为，不应重复实现相同门禁。

### 2.2 管理端读取和导出存在模式过滤，但调用方未传模式

文件：`cloudfunctions/admin/index.js`

- 第66—80行：`assertBookingInMode` 读取预约、用户、教师、课时包并按当前模式过滤关联数据。
- 第108—114行附近：`getDashboard` 使用 `event.dataMode || 'real'` 过滤用户、教师、课时包、预约、邀请码及教师内部资料。
- 第498—505行附近：`exportXlsx` 按请求模式过滤预约和关联对象。
- 第568—574行附近：`exportCsv` 按请求模式过滤。
- `listLessonBookings` 与 `listLessonLogVersions` 也按当前模式过滤。

风险/缺口：云函数有模式能力，但页面未统一传模式；因此当前管理端页面请求默认进入 real 模式。不能据此宣称 demo 模式已由管理端 UI 可用。

### 2.3 前端缺少全局模式状态和统一请求注入

文件：`miniprogram/app.js`

- 当前 `globalData` 有 `isRealAdmin`、`previewRole`、`previewTeacherId`、`previewStudentId` 等字段。
- 没有全局 `dataMode` 状态，也没有全局切换方法。

文件：`miniprogram/utils/api.js`

- `callCloud` 仅在真实管理员角色预览时注入 `previewTeacherId` 或 `previewStudentId`。
- 没有统一注入 `dataMode`。

文件：`miniprogram/pages/admin/dashboard/index.js`

- `getDashboard`、`updateConfig`、`exportXlsx` 调用均未显式传入 `dataMode`。

文件：`miniprogram/pages/admin/examples/index.js`

- 页面自身定义 `viewMode: 'demo'`。
- `onSwitchMode` 只更新该页 `viewMode`，`loadData` 只调用 `listDemoData`，然后在响应的 `items`、`realItems`、`unclassifiedItems` 中选择显示。
- 该局部查看模式不等同于管理端全局业务模式。

### 2.4 管理员教师/学生预览后端支持 dataMode，但前端没有传递

文件：`cloudfunctions/teacher/dataIsolation.js`、`cloudfunctions/student/dataIsolation.js`

- 两个模块均有 `normalizePreviewMode`，缺省为 real，并实现按模式解析管理员预览身份。
- 教师端 `resolveTeacherPreviewAccess` 与学生端 `resolveStudentPreviewAccess` 会校验管理员身份及目标对象的数据模式。

文件：`cloudfunctions/teacher/index.js` 第29—42、90—100行附近；`cloudfunctions/student/index.js` 第17—31、83行附近

- 云函数入口读取 `event.dataMode` 并用于管理员预览。
- 管理员预览的读取会调用对应的模式过滤函数。
- 管理员预览的写操作有只读拒绝门禁。

文件：`miniprogram/utils/api.js`

- 前端只注入预览对象 ID，不注入 `dataMode`。
- 因而管理员预览当前按后端缺省 real 模式执行，尚未打通 demo 预览。

## 3. 逐类操作现状

| 操作类别 | real 模式 | demo 模式 | 审计判断 |
|---|---|---|---|
| 管理总览统计 | 有模式过滤实现 | 有服务端过滤实现，但前端未传模式 | 前端未贯通 |
| 课程列表 | 有模式过滤实现 | 有服务端过滤实现，但前端未传模式 | 前端未贯通 |
| 课程历史版本 | 有模式过滤实现 | 有服务端过滤实现，但前端未传模式 | 前端未贯通 |
| XLSX/CSV 导出 | 有模式过滤实现 | 有服务端过滤实现，但前端未传模式 | 前端未贯通 |
| 教师审核/违规记录 | 真实数据操作 | 明确拒绝 | demo 写入未实现 |
| 邀请码生成 | 真实数据操作 | 明确拒绝 | demo 写入未实现 |
| 学员试课额度/赠课额度 | 真实数据操作 | 明确拒绝 | demo 写入未实现 |
| 教师赠课额度 | 真实数据操作 | 明确拒绝 | demo 写入未实现 |
| 回执更正/审核/追回/作废 | 真实数据操作 | 明确拒绝 | demo 写入未实现 |
| 账号绑定重置 | 真实数据操作且有真实身份校验 | 明确拒绝 | 门禁存在，需补拒绝测试 |
| 课时包分配/续课/结单 | 真实数据操作且有真实关联校验 | 明确拒绝 | demo 写入未实现 |
| 全局企微配置更新 | 修改全局配置 | 明确拒绝 | 门禁存在，demo 独立配置未实现 |
| 管理员预览教师/学生 | real 只读预览 | 后端可按模式解析，前端未传模式 | demo 预览未贯通 |

## 4. 下一批实施任务

### MODE-01｜全局模式状态

- 在 app 全局状态中建立明确的 `dataMode`，默认 real。
- 仅真实管理员可切换。
- 管理端全局导航入口展示当前模式和切换动作。
- 示例数据清理/未分类核验页面继续独立保留，不把其局部 `viewMode` 当作全局模式。
- 页面切换、重新进入页面时保持模式一致；不能只依赖单页面 data。

### MODE-02｜统一请求注入

- `callCloud` 对 admin/teacher/student 的受控请求统一注入 `dataMode`。
- 预览教师/学生时同时传入预览对象 ID 和当前模式。
- 非管理员教师、学生真实业务流程必须固定 real，不能允许客户端传 demo 改变真实用户身份。
- 服务端必须继续独立校验角色、对象归属和模式，不能信任客户端字段。

### MODE-03｜demo 业务写入实现

- 逐个实现 demo 模式下的审核、邀请码、试课额度、赠课额度、课时包、回执、配置等业务操作。
- 所有 demo 写入只作用于明确归属 demo 的记录及其关联记录。
- demo 事务不得读取/更新真实记录，不得混合 real/demo 关联。
- 尚未实现完整隔离的动作继续拒绝；不得为了让按钮可用而移除门禁。
- demo 配置应使用独立存储，不得覆盖 real 的 `app_config/global_config`。

### MODE-04｜管理员预览

- 管理员可分别预览 real/demo 教师及学生数据。
- 两种模式都只读。
- 对象身份、关联账号、课程和课时包必须处于同一模式。
- 页面明显展示当前预览模式，退出预览后恢复管理端模式。

### TEST-01｜必须补齐的自动化测试

- 所有 admin 页面请求都携带当前全局模式。
- admin/teacher/student 请求注入正确的模式与预览对象 ID。
- real 模式不能访问 demo 记录，demo 模式不能访问 real 记录。
- demo 写操作只能修改 demo 数据及 demo 关联记录。
- demo 事务遇到 real、未分类或跨模式关联必须拒绝且零写入。
- `resetUserBinding`、`updateConfig` 在 demo 模式必须拒绝且零写入。
- demo 配置更新不得改变 real 配置。
- 管理员预览 real/demo 均可读，所有写入口均拒绝。
- 对模式缺失、非法模式、身份不匹配和关联缺失进行负向测试。

## 5. 本轮边界与验收状态

- 本审计只读，不修改业务源码。
- 没有执行云端部署。
- 没有访问或修改线上业务数据。
- 本报告本身不能替代完整 V1.0 需求总档案；需求总档案仍需补齐到可访问工作区。
- 只有上述实现和测试逐项完成后，才可将全局模式隔离标记为完成。
