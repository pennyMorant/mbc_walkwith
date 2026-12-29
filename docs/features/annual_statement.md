# Annual Statement

状态：同步年度证明 CSV/多页 PDF 生成、下载、分享和后台审计闭环已接入；私有对象存储异步生成尚未接入

## Feature Goal

让会友获取年度奉献证明 PDF，让财务同工在管理 Web 中生成、重生成、查看状态、导出和审计年度证明。

## Non-Goals

- 不处理付款过程。
- 不改变交易最终状态。
- 不把手续费从会友年度奉献总额中扣除。
- 不让 App 生成可信证明。

## Owners

- Feature owner：backend statement service。
- PDF capability owner：pdf generation adapter。
- App surface：giving statements page and system share.
- Admin surface：annual statement management pages。
- Source of truth owner：backend confirmed giving records and statement metadata。

## Source Of Truth

后端拥有：

- 已确认奉献交易。
- statement metadata。
- PDF object key。
- statement status。
- generated timestamp。
- download authorization。

当前后端数据库存证明 identity、冻结总额、状态和权限；下载时 statement service 通过精确 identity 读取全部 confirmed gifts 并同步生成 CSV/PDF，不伪造 `pdfObjectKey`。未来接入异步对象存储后，object storage 才拥有 PDF 文件本体。

## State Model

年度证明状态：

- `pending`
- `ready`
- `sent`
- `failed`

更细的 queued/generating/revoked 状态属于后续任务系统增强；当前 App、Admin Web
和 shared contract 只消费以上四个 canonical 状态。

`outdated` 不是存储状态：后端每次读取时重算当前奉献合计，与冻结总额不同（之后有退款、争议败诉或
补记的奉献）即为 true，此时 `downloadAvailable` 为 false。后台提示重新生成，App 提示会友联系教会。
重新生成的是新的一份；会友列表每年只显示最新一份，后台保留全部。

## Capability Contracts

使用：

- pdf generation：生成证明 PDF。
- object storage：存储 PDF。
- audit log：生成、重生成、下载、导出。
- notification delivery：证明 ready 提醒。

## App Surface Boundary

App 可以：

- 请求年度证明列表。
- 请求生成或下载。
- 预览 PDF。一次只导出一份：一份证明在加载或预览时，其他证明的预览入口不可用，不并发请求，也不叠加预览弹层。
- 调用系统分享。
- 清理临时文件：分享完成后主动删除本次生成的临时 PDF；Android 分享插件自己的副本保留给接收方读取；写入新 PDF 时，以及 App 当前账户改变时（登出、会话被后端拒绝、重置密码、换会友登录），删除全部证明 PDF，包括该副本。

App 不可以：

- 计算年度总额。
- 生成可信 PDF。
- 长期把 PDF 放进普通缓存。
- 修改证明状态。

会友成功下载年度证明时，后端以会友 ID 和 statement ID 记录审计，只保留税年、
文件名和字节数等最小元数据；姓名、邮箱、CSV 内容和 PDF 内容不得进入审计日志。
不存在、未就绪或未授权的下载不得记录为成功下载。

管理员下载年度证明的审计同样不记录捐赠人姓名或邮箱：只记录税年、证明对应的会友
`userId`（全部捐赠人或仅按姓名生成的证明为 null）、`hasDonorEmail`、文件名和字节数。

## Admin Web Surface Boundary

管理 Web 可以：

- 按年份生成证明。生成表单用共享会友选择器按姓名或邮箱选择会友（需要 `users:read`，否则说明需要权限），不要求输入 User ID；会友留空且不填姓名时为全部奉献者生成。
- 重生成失败或过期证明。
- 查看生成状态。
- 下载或导出。
- 查看审计。

管理 Web 不可以绕过后端直接读私有 PDF。
管理 Web 和 App 的证明列表只消费 `downloadAvailable` 和 `outdated` 安全投影；`pdfObjectKey`、
bucket 与签名 URL 不进入客户端响应契约。

## Backend Service Boundary

Statement service 负责：

- 根据教会实际收到的奉献汇总总额（见 [giving_finance.md](../domains/giving_finance.md)），明细每行同一口径，
  相加等于总额；部分退款的行注明原金额。
- 使用 statement 的 user id、精确邮箱或精确姓名查询全部交易，不复用分页/模糊后台列表。
  姓名和邮箱是交易的捐赠人（在公开网站奉献时填写的），不是 Stripe 付款人。
  只选了会友或只填了邮箱时，证明上的姓名取自该年度最近一笔奉献；“All donors”只用于不指定捐赠人的汇总。
- 不扣手续费；年份按教会时区。
- PDF 抬头是教会名称、地址和税号（填写了才显示），支持中文姓名和类别。
- 生成 statement payload。
- 调用 PDF capability。
- 写入 statement metadata。
- 授权下载。
- 管理端按 statement ID 查看和下载，不能仅按年份选择证明。
- 记录审计：生成证明的审计行与证明在同一事务内写入，审计失败时不留下证明，重试只生成
  一份；查看和下载的审计由路由在答复前写入，只含税年、文件名、字节数等元数据。
- 生成请求必须带 `clientRequestId`（一次表单提交一个 UUID）。证明行保存这个 id（全表
  唯一）和年份加规范化捐赠人的哈希。service 在生成事务内、读取任何奉献之前按 id 加锁
  查找：同一 id 同一请求返回第一次生成的证明，不写入、不审计，答复丢失后的重试不会多出
  一份证明；同一 id 换年份或捐赠人返回 `409 idempotency_conflict`
  （`evidence.statementId`），不改动任何数据。Admin Web 生成表单在重试时保留同一个 id，
  生成成功或重新打开页面后换新 id；收到 `idempotency_conflict` 时保留所填内容、换新 id，
  并按上一次提交的年份重新加载证明列表，管理员核对后可以再次生成。

## Side Effects

- PDF 生成。
- 对象存储写入。
- 签名下载 URL。
- 通知发送。
- 审计日志。

## Lifecycle And Recovery

当前 PDF 由明确下载动作同步生成；多页明细不得被单页裁切。异步对象存储生成属于后续能力升级。

恢复路径：

- 生成失败可重试。
- 签名 URL 过期可重新请求。
- PDF 文件缺失时 statement 进入 recoverable error。
- 重生成必须写审计。

## Error Model

稳定错误：

- `statement_not_ready`
- `statement_year_invalid`
- `statement_no_confirmed_gifts`
- `statement_generation_failed`
- `statement_pdf_missing`
- `statement_download_expired`
- `statement_permission_denied`
- `statement_stale`
- `statement_currency_mismatch`

## Main Logic Chain

```text
member/admin requests statement
-> backend validates actor and year
-> statement service reads confirmed gifts
-> service adds up what the church received
-> PDF capability generates file
-> object storage stores PDF
-> statement metadata is marked ready
-> App downloads signed URL
-> App previews or shares temporary file
-> App cleans temporary share file after the share flow returns
-> App deletes every statement PDF on the next export and when the account changes
```

## Failure Chains

必须验证：

- 该年无 confirmed gifts。
- PDF 生成失败。
- 对象存储写入失败。
- 下载链接过期。
- 用户访问别人的证明。
- 财务角色不足。
- 重生成审计。

## Verification Checklist

- 金额来自 confirmed gifts。
- 超过后台交易列表上限的明细仍完整计入证明和多页 PDF。
- 生成后交易变化时拒绝拼接旧总额和新明细，要求重生成。
- 不把不同币种直接相加。
- 部分退款、败诉争议从证明中扣除，手续费不扣；证明生成后金额变化显示为过期。
- PDF 不在普通长期缓存。
- 下载授权由后端判断。
- 生成、下载、导出有审计。

## Related Docs

- [giving_flow.md](giving_flow.md)
- [../domains/giving_finance.md](../domains/giving_finance.md)
- [../capabilities/pdf_generation.md](../capabilities/pdf_generation.md)
- [../capabilities/object_storage.md](../capabilities/object_storage.md)
