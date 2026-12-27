# 示例/真实数据全局模式隔离实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 在管理端建立全局 real/demo 数据模式；让管理员可用示例数据验证三端功能，同时从前后端保证示例与真实数据彻底隔离。

**Architecture:** 增加 app 级 dataMode，统一由 callCloud 传递；管理端所有页面共享模式切换组件。云函数以服务端记录标记和关联关系验证模式。real 模式教师/学生预览只读；demo 模式可写但只能写 demo。数据管理中心固定 real。

**Spec:** docs/superpowers/specs/2026-12-28-global-demo-real-data-mode-design.md

## 全局约束

- 不把 isRealAdmin、previewRole 与 dataMode 混为一谈。
- dataMode 默认 real；非法/缺失时按 real 处理。
- 前端传参不能代替后端校验。
- unclassified 数据不自动并入 real 或 demo。
- 数据管理中心固定管理 real 数据。
- 不进行真实业务数据破坏性测试；不部署生产云函数。
- 所有新写入记录必须显式标记 isDemo/dataOrigin。
- 关联记录必须同模式，禁止跨模式引用。

## Task 1：模式隔离纯函数与测试（先RED）
**Files:**
- Modify: cloudfunctions/admin/demoData.js
- Modify: cloudfunctions/student/dataIsolation.js
- Modify: cloudfunctions/teacher/dataIsolation.js
- Create/Modify: tests/dataModeIsolation.test.js

- [ ] 为 real/demo/unclassified 过滤、关联记录归属、跨模式拒绝建立测试。
- [ ] 先运行测试确认因缺少 demo operational filtering / mode assertions 而失败。
- [ ] 实现可测试的纯函数，确保 demo 集合只包含 demo 标记和 demo 关联记录，real 集合只包含 real 标记和 real 关联记录。
- [ ] 增加交叉引用、缺失标记、关联对象不完整的负向测试。

**Task 1 执行结果（本地隔离副本）：** 定向测试 7/7 通过；全量测试 215/215 通过，0 failed/0 skipped；项目 JS 语法检查通过；37 份 JSON 解析通过。该批只建立纯函数能力，尚未接入任何页面或云函数业务动作。\n\n## Task 2：全局 dataMode 与管理端入口
**Files:**
- Modify: miniprogram/app.js
- Modify: miniprogram/utils/api.js
- Create: miniprogram/components/admin-data-mode-switch/*
- Modify: all miniprogram/pages/admin/* page JSON/WXML/JS that need shared mode state

- [ ] 默认 real，跨页面保存；登出清除并回到 real。
- [ ] 任一管理端页面切换模式后，全局状态同步并重新加载。
- [ ] 切换时清空 previewTeacherId/previewStudentId，避免跨模式身份复用。
- [ ] 模式入口显示当前模式，且不与管理端/教师端/学生端角色切换混淆。

## Task 3：管理员预览身份选择与后端鉴权
**Files:**
- Modify: cloudfunctions/student/index.js
- Modify: cloudfunctions/teacher/index.js
- Modify: miniprogram/pages/admin/dashboard/*
- Modify: miniprogram/pages/admin/examples/*

- [ ] real 模式只允许选择 real 教师/学生；预览只读。
- [ ] demo 模式只允许选择 demo 教师/学生；写操作仅作用于 demo。
- [ ] 为 demo 模式建立明确的目标身份选择交互；不自动回退到真实账号。
- [ ] 后端每次请求重新校验目标账号、教师档案和关联记录的模式。

## Task 4：管理端查询、操作与导出按模式隔离
**Files:**
- Modify: cloudfunctions/admin/index.js
- Modify: admin pages that list/edit/export teachers, students, packages, bookings and invite codes
- Modify: cloudfunctions/admin/exportXlsx.js and CSV export path

- [ ] getDashboard、所有列表、详情、统计、写操作和导出均按 dataMode 选择集合。
- [ ] demo 写操作写入 isDemo:true/dataOrigin:'demo'；real 写操作写入 isDemo:false/dataOrigin:'real'。
- [ ] data management center API 固定 scope=real，不能由客户端传 demo 绕过。

## Task 5：学生/教师端示例模式完整业务链
**Files:**
- Modify: cloudfunctions/student/index.js
- Modify: cloudfunctions/teacher/index.js
- Modify: lessonFlow and any helper that creates bookings, packages or lesson log versions
- Modify: student/teacher preview pages

- [ ] demo 模式 listTeachers 只显示 demo 教师。
- [ ] demo 学员可在 demo 模式预约；新 booking 和权益记录均标记 demo。
- [ ] demo 教师可接课、改期、提交回执；booking 与 lesson_log_versions 保持 demo。
- [ ] demo 管理员可审核/追回/作废/更正；课时包余额与操作记录只修改 demo。
- [ ] real 模式预览端所有写入口继续被前后端拒绝。

## Task 6：自动消课、导出和安全回归
**Files:**
- Modify: autoConfirm and related tests if required
- Modify: exportXlsx/CSV tests
- Create/Modify: end-to-end isolated fixtures

- [ ] 自动消课不依赖UI dataMode，逐条按记录模式及关联数据安全处理。
- [ ] 测试 demo 导出只含 demo，real 导出只含 real，unclassified 不进入两者。
- [ ] 测试跨模式关联、错误身份、绕过前端直接调用云函数等负向路径。
- [ ] 全量 Node 测试、JS 语法、JSON、WXML 结构检查通过。
- [ ] 未取得云端认证状态前不查询或写入真实云环境。

## 完成边界

只有全局入口、身份选择、前后端隔离、三端 demo 写入、real 只读预览、导出和自动消课全部通过对应测试后，才可标记本阶段“已通过指定自动化测试”。真机三端验收与生产部署仍需单独进行。
