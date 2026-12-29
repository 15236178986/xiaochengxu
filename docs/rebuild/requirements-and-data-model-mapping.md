# 青伴课堂重建：需求—数据模型—验收映射（初稿）

## A. 需求来源与优先级

1. Notion《青伴课堂管理小程序1.0 · 项目逐字书（初版）》：第一轮需求原始基线。
2. Notion《青伴课堂2.0｜第三窗口对齐与需求增补记录（2026-12-28）》：后续增量、修订和源码核查记录。
3. 当前对话之前用户已明确的业务修订：如与旧实现记录冲突，按用户后续明确确认的规则执行，并保留冲突记录，不覆盖原文。
4. 历史PR实现、测试、CI记录：仅作为待复核的源码/测试成果，不自动等于用户验收通过。

## B. 四类数据中心——用户原始要求与实现口径

Notion第51.1节保留的用户原文：
> 额外还需要总览的全部学生和老师订单数据表和课程数据分四个页面切换展示

四个一级视图固定为：
- 学生订单
- 教师订单
- 学生课程
- 教师课程

并保留跨四类综合总览；不增加第五个分类来替代这四类。

### B1. 业务对象映射

当前main数据库模型中，预约/订单/课程生命周期的核心记录是 `bookings`。不得凭页面名称虚构独立orders或courses集合。

- 学生订单：同一booking按studentId主体视角呈现，保留从待老师接单到完成、取消、作废、冲正等全部订单生命周期记录。
- 教师订单：同一booking按teacherId主体视角呈现，字段顺序和主体关联以教师为中心。
- 学生课程：按studentId展示已进入课程执行生命周期的booking；未接单与取消记录仍保留在订单视图，不冒充已发生课程。
- 教师课程：按teacherId展示相同课程执行记录。
- 同一booking可以出现在学生与教师两个视角；跨四类综合统计按唯一bookingId去重，不能简单把四个列表行数相加。
- 课时包是独立权益对象，使用 `lessonPackages` 管理，不能混进订单数或课程数。

### B2. main当前集合与字段（来自db-init样例和源码）

| 集合 | 已核验主要字段 | 数据中心用途 |
|---|---|---|
| accounts | accountId、name、role、isRealAdmin、dataMode、status、expiresAt、isDeleted | 账号/权限关联 |
| students | studentId、accountId、name、gradeLevel、subjects、trialQuotaRemaining、compensationTrialRemaining、regularHoursRemaining、dataMode、isDeleted | 学员档案及课时权益 |
| teachers | teacherId、accountId、name、subjects、school、grade、avatarUrl、status、reviewStatus、internalLevel、giftQuotaHours、giftQuotaUsedHours、dataMode、isDeleted | 教师资料及内部管理数据 |
| lessonPackages | packageId、studentId、teacherId、subject、status、initialLessons、totalLessons、remainingLessons、appendRecords、changeSnapshots、frozen、dataMode、isDeleted | 课时包及余额详情 |
| bookings | bookingId、studentId、teacherId、packageId、subject、quotaType、scheduledAt、status、classFinished、receiptId、receiptConfirmedSentAt、autoConfirmAt、consumptionConfirmed、dataMode、isDeleted | 四类订单/课程视角 |
| receipts | receiptId、bookingId、teacherId、studentId、replayUrl、replayExtractCode、classFeedback、classInfo、classDate、durationMinutes、studentPerformance、homework、confirmedSentAt、replayExpiresAt、status、dataMode、isDeleted | 回执详情与关联 |
| operationHistory | logId、dataMode、actorId、actorName、actorRole、action、targetType、targetId、beforeSummary、afterSummary、createdAt | 独立操作记录总览 |
| inviteCodes | code、targetRole、status、expiresAt、issuedBy、redeemedBy、dataMode、isDeleted | 邀请码数据管理 |

注：表中是当前样例/源码可见字段，不宣称所有生产历史记录均已具有这些字段。实现需兼容历史缺字段数据并明确显示“未记录”，不能推测补全。

## C. 数据中心页面必须可用的行为

每个四类页面都必须具备：
- 可实际加载的列表，不是只有分类名称和统计数字。
- 明确的详情入口；点击后打开正确booking详情。
- 分页与搜索；切换分类/搜索后旧请求不能覆盖新结果。
- 分类统计与综合统计；跨主体视角去重规则明确。
- 当前分类的真实XLSX导出，实际下载并能打开。
- 详情展示学生、教师、科目、课程类型/标签、预约时间、完成时间、课时包、状态、回执及相关操作记录。
- 数据源为空、加载失败、权限不足时显示真实状态，不伪造示例行或静态成功提示。

另需独立操作记录总览：对象类型/名称/编号、操作人/角色、时间、动作、变更前后内容；历史缺少新旧值时显示“未记录”，不从当前状态反推历史；不展示用户明确不需要的“原因备注”列。

## D. 历史PR #18数据中心成果的处理

Notion第51节记录的PR #18数据中心代码（提交历史可定位到 `096ce7e3e7654f552ab9f65ad5827659e887a813`）曾包含：
- 四类视角数据构建与跨类去重；
- 学生详情聚合；
- 四类独立XLSX导出字段；
- 数据中心页面四分类、搜索、分页、详情弹窗、导出入口；
- 回执版本按模式隔离；
- 对应测试文件。

PR #18当前已关闭且未合并，原分支名已无法按分支引用读取；上述文件可按历史提交SHA读取。它们是可复核、可移植的历史成果，不等于用户验收通过。重建时逐项审查其数据模型（旧版本使用users等集合）并适配main当前accounts/students/teachers/lessonPackages/bookings/receipts模型，不得原样照搬造成字段错配。

## E. 数据模式与数据管理边界冲突记录

Notion第51.5节记录过“数据中心按当前模式展示对应数据”的历史实现描述。与之不同，用户在后续对话中明确修订：
- 示例模式与真实模式切换是独立功能；
- 数据管理是另一项独立功能，只管理真实业务数据；
- 示例数据不是数据管理中的真实业务记录；
- 示例模式用于三端功能验证，真实模式用于真实端侧展示；
- 隔离覆盖查询、写入、统计、导出、批量操作。

本轮按用户后续明确修订执行：数据中心只读取/管理真实业务数据；示例模式验证入口与数据管理入口分开。Notion第51.5节作为历史实现记录保留，不覆盖该后续业务修订。任何需要把示例记录加入数据管理的设计均不得自行实现。

## F. 业务操作边界

- 课时包“作废剩余课时”“删除误创建课时包”“修改剩余课时数量”是三个并列动作；删除必须检查关联记录并保留可追溯性；作废不删除已完成历史。
- 正课课时调整仅管理员执行；客诉补偿优先使用管理赠课或教师赠课，不轻易改动正课余额。
- 试课次数由管理员设置并受上限约束；不得按教师档位自动分配。
- 教师资料卡必须有真实编辑入口，支持照片、公开资料、多条外链视频标题/简介/封面/排序的维护。
- 回放和试讲视频不上传文件，使用腾讯会议/网盘外链；展示端使用卡片。腾讯会议回放跳转可行性必须先真机验证，能直达实际播放页才算成功；不能则按用户确认的方案选择复制兜底，不能把入会页当回放。
- 每个booking最多一次有效消课；自动重试可发生，但不能重复扣课时或重复记账。

## G. 本轮已核实的main缺口

- `miniprogram/pages/admin/data/index.wxml`只有模式说明、四个数字、只读扫描入口和操作日志摘要；四类数字没有可点击列表入口，没有详情按钮、分页、搜索、表格或导出按钮。
- `miniprogram/pages/admin/data/index.js`只调用getOverview/listOperationLogs/scanUnclassified，没有分类列表、详情、导出或下载处理。
- `cloudfunctions/dataService/index.js`的getOverview把lessonPackages数量同时赋给学生订单和教师订单，把bookings数量同时赋给学生课程和教师课程，不能作为四类业务统计。
- listOperationLogs最多返回200条，没有分页/筛选/导出。
- scanUnclassified每集合limit(1000)，不能称为全量盘点。
- 多个main云函数此前把event.__testCaller或硬编码管理员/学生对象作为默认身份。重建分支已开始移除这一身份回退，改由CloudBase OPENID查询accounts。

## H. 本轮验收必须分别报告

1. 代码/单元测试通过；
2. GitHub Actions完整CI通过；
3. 微信开发者工具实际导入/编译；
4. 模拟账号三端端到端操作；
5. 微信真机交互；
6. 生产环境部署与真实业务数据验收。

本轮明确不执行第6项。第3至第5项若没有真实工具/设备操作证据，必须标记“未验收”，不得以代码检查或CI通过代替。
