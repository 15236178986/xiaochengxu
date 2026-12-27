# 青伴课堂 2.0 统一交付实施计划

> **For agentic workers:** Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax.

**Goal:** 将分散在多个 GitHub 分支和腾讯云生产函数中的青伴课堂 2.0 改动统一成可验证的前端交付版本和后端部署版本。

**Architecture:** 以 `classroom-remediation-audit-20261227` 为源码基线，在独立分支内修复测试、合并外链作品集、统一教师资料字段和学生展示接口。GitHub 保存前端工程和可追溯后端源代码，腾讯云 CloudBase 负责后端运行；生产函数部署必须在源码、依赖和回归测试全部核对后进行。

**Tech Stack:** 微信原生小程序、Node.js 20、微信云开发 SDK、CloudBase NoSQL/SCF、SheetJS CE、GitHub Actions。

**Spec:** `docs/superpowers/specs/2026-12-27-unified-delivery-design.md`

## Global Constraints
- 正式 GitHub 仓库为 `15236178986/xiaochengxu`；`qingbanxiaochengxu` 当前为空，不作为本轮交付目标。
- 交付完整项目结构，不得只上传页面文件；保留 cloudfunctions、管理端、教师端、学员端、project.config、脚本、测试和配置。
- 不触碰 `qingban` 的腾讯云 TKE 工作流，不清空或迁移 `qingban`；不影响 `qingban-2` / `qingban-3` Pages 部署及 `qingban.runs-at.dev`。


- 不修改 main，不合并 PR #2，不删除现有分支。
- 不对真实业务数据执行标记、删除、重置或其他破坏性操作。
- 正课课时仅管理员可调整；试课/管理赠课/老师赠课仅记录数量，不参与金额结算。
- 教师提交回执后 24 小时管理员审核，之后家长 48 小时确认，超时规则保持不变。
- 教师本人可编辑自己的资料；管理员预览只读。
- 教师可上传形象照片和视频封面，不可上传视频文件本体；授课视频使用外部分享链接。
- 外链平台标签由后端识别并返回，前端不猜测。
- 腾讯云当前只有生产环境；未获得最终部署确认前不覆盖生产云函数。
- 未经微信开发者工具编译和真机验收，不得宣称整体上线。

## Review Focus

- 管理员账号关联教师档案时，示例数据标记/清理不得误伤管理员或真实关联记录。
- 同一赠课 requestId 携带不同课程内容时不得误判为安全重试。
- 老预约缺少姓名冗余字段时，XLSX 仍应通过关联记录导出正确姓名。
- 裸域名、含提取码的分享文本、未知外链和历史 cloud:// 视频都必须安全处理。
- 旧教师资料字段、缺少作品集字段、空链接和部分上传失败不得导致页面崩溃或静默保存失败。

---

### Task 1: 修复当前 CI 红灯

**Files:**
- Modify: `cloudfunctions/admin/demoData.js`
- Modify: `cloudfunctions/teacher/index.js`
- Modify: `cloudfunctions/admin/index.js` 或 `cloudfunctions/admin/exportXlsx.js`
- Test: `tests/demoData.test.js`
- Test: `tests/teacherGiftIdempotency.test.js`
- Test: `tests/adminExportHandler.test.js`

**Interfaces:**
- 示例数据标记必须在完整预检无错误后才写入。
- 赠课请求使用 requestId 和规范化请求内容进行幂等比较。
- 导出行使用 bookings 的 studentId/teacherId 回查 users/teachers，补齐缺失姓名。

- [ ] 修正示例数据标记逻辑：管理员账号即使命中旧种子 ID 也跳过；真实关联记录保留；预检有错误时不执行任何更新。
- [ ] 修正教师赠课 requestId：同内容重试返回原结果，不同内容返回明确冲突。
- [ ] 修正 XLSX 导出：对缺少 studentName/teacherName 的历史预约补齐姓名。
- [ ] 运行相关单测，确认原有失败从 RED 变为 GREEN。
- [ ] 运行完整测试套件并检查语法。

### Task 2: 统一教师作品集前后端

**Files:**
- Modify: `cloudfunctions/teacher/index.js`
- Modify: `cloudfunctions/student/teacherProfileSerializer.js`
- Create: `cloudfunctions/teacher/linkProviders.js`
- Create: `cloudfunctions/student/linkProviders.js`
- Modify: `miniprogram/pages/teacher/profile/index.js`
- Modify: `miniprogram/pages/teacher/profile/index.wxml`
- Modify: `miniprogram/pages/teacher/profile/index.wxss`
- Modify: `miniprogram/pages/student/detail/index.js`
- Modify: `miniprogram/pages/student/detail/index.wxml`
- Modify: `miniprogram/components/cover-card/index.wxml`
- Test: `tests/teacherProfileHandler.test.js`
- Test: `tests/teacherProfileSerializer.test.js`
- Test: `tests/teacherLinkProviders.test.js`

**Interfaces:**
- `normalizeExternalLink(input)` 接受完整 URL、裸域名和分享文本，返回规范 URL。
- `extractShareCode(input)` 提取分享码。
- `detectProvider(url)` 返回稳定的 `{ key, label }`。
- `updateProfile` 持久化教育字段、形象照片、视频封面和 portfolioVideos。
- 学员端序列化结果包含 `education`、`degree`、`teachingExperience`、`specialties`、每条视频的 `linkLabel` 及首条视频的 `videoLabel`。

- [ ] 先补测试：裸 meeting.tencent.com、网盘链接、提取码、未知域名和历史 cloud:// 数据。
- [ ] 先补测试：教师更新教育字段后数据库持久化；学员 serializer 返回这些字段和 linkLabel。
- [ ] 把外链解析模块放入真正的 cloudfunctions 子目录。
- [ ] 教师资料页保留多张形象照片、多个视频链接、视频封面；删除视频文件上传按钮和对应处理函数。
- [ ] 学员端视频卡片和首页卡片只显示后端返回的平台标签；缺少标签时显示中性“外部链接”，不猜测平台、不固定显示“试讲预览”。
- [ ] 运行作品集相关测试和全量测试。

### Task 3: 核对管理员、学员与业务规则

**Files:**
- Review/modify: `cloudfunctions/auth/index.js`
- Review/modify: `cloudfunctions/admin/index.js`
- Review/modify: `cloudfunctions/student/index.js`
- Review/modify: `cloudfunctions/autoConfirm/index.js`
- Review/modify: `miniprogram/pages/admin/teachers/index.js`
- Review/modify: `miniprogram/pages/admin/examples/index.js`
- Review/modify: `miniprogram/pages/admin/bookings/index.js`
- Review/modify: `miniprogram/pages/admin/packages/index.js`
- Review/modify: `miniprogram/pages/teacher/bookings/index.js`
- Review/modify: `miniprogram/pages/student/bookings/index.js`

- [ ] 核验管理员教师详情、内部评估、赠课额度发放和操作历史。
- [ ] 核验试课次数管理员配置、免费用户默认 1 次、付费后管理员手动增加且有上限。
- [ ] 核验老师赠课额度由管理员发放，教师只能在额度内补偿。
- [ ] 核验正课回执审核、退回重提、24 小时自动放行、48 小时家长确认、超时自动消课。
- [ ] 核验追回、作废、恢复课时、冲正更正、非正课作废统计和审计记录。
- [ ] 核验示例数据隔离、预览、二次确认、关联真实记录保护。
- [ ] 核验 XLSX 前端下载、打开、示例数据过滤和大数据量测试。

### Task 4: 对齐腾讯云线上版本

**Files:**
- Source packages for: `auth`、`admin`、`teacher`、`student`、`autoConfirm`

- [ ] 对比每个线上函数的 CodeInfo、依赖包、辅助模块、触发器与 GitHub 源码。
- [ ] 找回或重建线上已存在但 GitHub 未追踪的辅助模块，避免回滚 resetBinding、packageAdjust、studentProfile、grants、operationLogs、comp_trial、demoMark 等现有能力。
- [ ] 核验 NoSQL 集合权限、索引和云存储权限；不改真实数据。
- [ ] 生成每个函数可复现部署包及 SHA256 清单。
- [ ] 只有在全部测试通过且获得生产部署确认后，才更新线上函数；不重置数据库，不改动现有定时器。

### Task 5: GitHub 前端交付和验收证据

**Files:**
- Modify: `.github/workflows/ci-qingban.yml`
- Create/Update: `README_交付与验收清单.md`
- Build: `dist/青伴课堂2.0-微信小程序工程.zip`

- [ ] 确保打包根目录包含 `project.config.json`、`miniprogram/`、`cloudfunctions/`。
- [ ] 运行全量 Node 测试、JS 语法、JSON、WXML 和 ZIP 内容检查。
- [ ] 生成可下载 GitHub Actions artifact。
- [ ] 创建独立交付 PR，保持 Draft，未经用户要求不合并。
- [ ] 记录微信开发者工具编译、体验版上传、真机管理员/教师/学员流程的待验收清单。

