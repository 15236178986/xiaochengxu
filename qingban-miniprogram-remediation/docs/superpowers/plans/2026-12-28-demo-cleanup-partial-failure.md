# 示例数据清理部分失败处理实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让示例数据清理在中途失败时准确返回部分完成数量、失败记录和重新扫描的剩余数量。

**Architecture:** 保留现有全量预检查与子记录优先删除顺序；逐条删除遇错立即停止。失败后重新扫描全部集合，返回真实剩余摘要；下一次调用始终重新预检查，不复用旧计划。

**Tech Stack:** CloudBase Node.js SDK、Node.js built-in test runner。

**Spec:** `docs/superpowers/specs/2026-12-28-demo-cleanup-partial-failure-design.md`

## Global Constraints

- 不修改 main、PR #4、PR #10 和已存在历史分支。
- 不执行 CloudBase 部署或线上真实数据清理。
- 不移除任何已有示例/真实关联阻断条件。
- 不宣称本任务解决并发写入竞态、标记流程部分失败或审计日志缺口。
- 所有行为变更先写失败测试并观察预期失败，再修改生产代码。

## Review Focus

- 删除第 N 条失败时，失败后面的记录不得继续删除。
- 失败后重新扫描失败时，剩余数量必须明确未知，不得填零。
- 再次执行必须重新扫描全部集合，而非使用上一次预览缓存。
- 已有真实/未分类关联阻断仍必须在任何删除前阻止执行。
- 结果字段对成功、预检查阻断、部分失败三种情况必须稳定。

---

### Task 1: 部分失败的回归测试

**Files:**
- Modify: `qingban-miniprogram-remediation/tests/demoData.test.js`
- Modify: `qingban-miniprogram-remediation/tests/adminDemoManagerUI.test.js`
- Modify: `.github/workflows/ci-qb-wave6.yml`（将 PR #11 分支加入该工作流的 PR 目标白名单，确保后续提交有自动化验证）

**Interfaces:**
- 测试使用现有 `demoData.deleteAll(db, openid)`。
- Fake DB 增加按 `collection:id` 注入删除失败的能力，并在成功删除时同步更新内存集合，便于验证失败后的真实剩余摘要。

- [x] **Step 1: 为 fakeDb 增加 failRemoves 注入和实际移除语义**
- [x] **Step 2: 新增测试 `demo cleanup reports partial deletion and stops after first remove failure`**
  - 创建一组相互关联且全部明确标记 demo 的学生/教师/课时包/课程/内部档案/邀请码数据。
  - 在教师记录删除时注入错误。
  - 断言 `ok === false`、`partial === true`，已删除计数准确，`failed.collection/id` 准确，`remaining` 来自失败后扫描，且教师之后的用户记录未删除。
- [x] **Step 3: 新增测试 `demo cleanup reports unknown remaining counts when post-failure rescan fails`**
- [x] **Step 3a: 新增测试 `demo cleanup does not claim complete when new demo data appears during deletion`**
- [x] **Step 3b: 新增 UI 测试 `demo manager explains partial cleanup counts and refreshes remaining records`**
- [x] **Step 3c: 新增测试 `demo cleanup is not labeled partial when the first deletion fails before any record is removed`**
  - 在删除失败后再注入某集合读取失败。
  - 断言 `remaining === null`、`remainingError` 非空，不伪造剩余数量。
- [ ] **Step 4: 运行定向测试确认 RED**
  - Run: `node --test qingban-miniprogram-remediation/tests/demoData.test.js`
  - Expected: 两个新测试因当前 `deleteAll` 抛出删除异常而失败。
- [x] **Step 5: 扩展 CI PR 目标分支**
  - 为 `ci-qb-wave6.yml` 的 pull_request.branches 加入 `qb-pr4-wave7-data-mode-audit-20261228`。

### Task 2: 实现部分失败结果

**Files:**
- Modify: `qingban-miniprogram-remediation/cloudfunctions/admin/demoData.js`
- Modify: `qingban-miniprogram-remediation/miniprogram/pages/admin/examples/index.js`
- Test: `qingban-miniprogram-remediation/tests/demoData.test.js`

**Interfaces:**
- `deleteAll(db, openid)` 保持现有函数签名。
- 返回字段按设计文档“结果契约”固定。

- [x] **Step 1: 初始化所有集合的删除计数为 0**
- [x] **Step 2: 预检查阻断时返回零删除计数及剩余摘要**
- [x] **Step 3: 逐条删除时捕获首个失败并立即停止；仅已实际删除至少一条时才标记 partial=true**
- [x] **Step 4: 失败后重新执行全量 `inspectForDeletion` 生成剩余摘要**
- [x] **Step 5: 重新扫描失败时返回 `remaining: null` 与 `remainingError`**
- [x] **Step 5a: 删除计划完成后执行最终全量复查，残留数据或复查失败不得返回成功**
- [x] **Step 6: 运行全量测试确认 GREEN**
  - Run: `node --test qingban-miniprogram-remediation/tests/demoData.test.js`
  - Expected: 所有定向测试通过。

### Task 3: 全量验证与交付

**Files:**
- No further production files unless a failing regression test proves necessary.

- [x] **Step 1: 运行全量测试**
  - Run: `node --test qingban-miniprogram-remediation/tests/*.test.js`
  - Expected: 0 failures。
- [x] **Step 2: 运行 CI 中同等 JS 语法、JSON、WXML 检查**
  - Expected: 所有检查通过。
- [x] **Step 3: 核验 PR diff 只包含本计划相关文件和设计/计划文档**
- [x] **Step 4: 记录未解决边界**
  - CLEAN-02 并发写入竞态、CLEAN-03 标记部分完成、CLEAN-04 独立审计日志仍未完成。
- [x] **Step 5: 创建 Draft PR，保持不合并、不部署**
