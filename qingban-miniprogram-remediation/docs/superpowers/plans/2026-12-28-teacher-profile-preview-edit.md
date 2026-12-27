# 教师资料预览与编辑分离实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 教师名片档案默认展示资料预览，编辑操作进入独立页面，保存后返回并刷新预览；管理员教师端预览始终只读。

**Architecture:** 将当前资料页拆为只读预览页和教师专属编辑页。编辑页复用现有图片/视频管理与 updateProfile 数据契约；预览页只负责读取和展示。保留 PR #5 后端管理员预览写入拒绝逻辑。

**Tech Stack:** 微信小程序原生 WXML/WXSS/JavaScript、Node.js node:test。

**Spec:** docs/superpowers/specs/2026-12-28-teacher-profile-preview-edit-design.md

## Global Constraints

- 基础版本是 PR #4；本批远端实施分支以 PR #5 head d4c91a1736cb9d23f793e7ca273522a013d287c9 为父提交。
- 不修改 PR #4、PR #5、main、PR #2、PR #3。
- 管理员切换到教师端预览真实资料时只读；教师本人仍可编辑自己的公开资料。
- 不新增数据库字段，不改变 portfolioImages、portfolioVideos 与旧字段兼容契约。
- 不部署云函数，不操作线上真实业务数据。

## Review Focus

- 管理员通过教师端预览访问编辑路由时，必须被拒绝；后端 updateProfile 仍必须拒绝管理员。
- 教师保存后返回预览页时，不能继续显示旧缓存；必须重新读取云端资料。
- 图片或视频为空、只有旧版单图/单视频字段时，预览仍应兼容显示。
- 保存请求失败或上传失败时，编辑页不能错误返回并丢失尚未保存的表单状态。
- 连续点击保存或编辑入口时，不得产生重复写入或重复页面跳转。

## 执行记录

- 定向测试：15/15 通过。
- 全量测试：208/208 通过，0 failed，0 skipped。
- 项目 JS 语法检查通过；37 份 JSON 解析通过；本批两个 WXML 文件结构解析通过。
- 微信开发者工具编译、真机图片上传/视频链接编辑、真实账号端到端测试、小程序上传与云端部署未执行。
