# 管理员教师端预览只读实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 管理员从管理端切换到教师端预览真实教师资料时只能查看，不能通过页面或云函数修改资料。
**Architecture:** 教师资料页按真实教师/管理员预览身份决定编辑能力；云函数对管理员预览的 updateProfile 写入请求作服务端拒绝。真实教师自助编辑保持不变。
**Tech Stack:** 微信原生小程序 JS/WXML、CloudBase 云函数、Node.js 内置测试运行器。
**Spec:** `docs/superpowers/specs/2026-12-28-admin-preview-readonly-design.md`

## Global Constraints
- 管理员切换到教师端或学生端查看真实数据时只读预览；管理员留在管理端仍可执行真实数据管理操作。
- 真实教师仍可编辑自己的公开资料。
- 不部署云函数，不对线上真实教师档案执行写入测试。
- PR #4 是待改进基础版本；本分支从其指定提交派生，不改写PR #4。

## Review Focus
- 管理员未选择教师时不能进入错误的资料预览。
- 管理员直接携带旧 `previewProfileEdit=true` 请求也必须被后端拒绝。
- 普通真实教师编辑资料的权限不能被误关。
- 管理员管理端教师动作不应因教师端预览只读而失效。
- 管理员从教师端其他页面尝试写入仍需在后续全站权限审计中覆盖。

---

### Task 1：教师资料预览前端只读

**Files:**
- Modify: `miniprogram/pages/admin/teachers/index.js`
- Modify: `miniprogram/pages/admin/teachers/index.wxml`
- Modify: `miniprogram/pages/teacher/profile/index.js`
- Modify: `miniprogram/pages/teacher/profile/index.wxml`
- Test: `tests/teacherProfilePreview.test.js`

**Interfaces:**
- Consumes: `isRealAdmin()`、`app.globalData.previewTeacherId`、现有 `canEditProfile` 状态。
- Produces: 管理端“预览教师展示资料”入口；管理员预览时 `canEditProfile=false`，真实教师时 `canEditProfile=true`。

- [x] 编写并验证管理员预览只读的前端测试。
- [x] 修改管理端入口名称和处理器，明确为预览。
- [x] 管理员预览时隐藏编辑表单，保留只读资料展示。
- [x] 运行对应测试确认通过。

### Task 2：云函数管理员预览写入门禁

**Files:**
- Modify: `cloudfunctions/teacher/index.js`
- Test: `tests/teacherProfilePreviewEditing.test.js`

**Interfaces:**
- Consumes: `requireTeacher()` 返回的 `isPreviewAdmin`。
- Produces: 管理员预览调用 `updateProfile` 时返回只读错误，不写入教师资料；真实教师调用仍可更新本人资料。

- [x] 编写管理员写入拒绝和真实教师正常编辑的测试。
- [x] 先运行测试确认原实现允许管理员写入。
- [x] 在 updateProfile 写入前拒绝所有管理员预览请求。
- [x] 删除管理员预览写入及其专属 profileEditHistory 分支。
- [x] 运行对应测试确认通过。

### Task 3：完整回归

**Files:** 本任务涉及的七个文件。

- [x] 运行 `node --test tests/*.test.js`。
- [x] 对全部 JavaScript 执行 `node --check`。
- [x] 解析全部 JSON。
- [x] 检查全部 WXML 标签结构。
