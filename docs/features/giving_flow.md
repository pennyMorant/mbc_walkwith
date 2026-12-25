# Giving Flow

状态：Stripe Checkout/webhook、交易、费用、部分/全额退款、争议和 payout 对账代码闭环已接入；真实 Stripe 环境待验收

## Feature Goal

让会友通过 App 发起奉献，让后端通过 Stripe 确认交易最终状态，让财务同工在管理 Web 中查看交易、手续费、退款、争议、payout 和对账。

## Non-Goals

- 不是 App Store 或 Play 数字内购。
- 不处理原始卡号。
- 不让 App 成为交易最终状态 owner。
- 不定义年度证明 PDF 版式，年度证明见 [annual_statement.md](annual_statement.md)。

## Owners

- Feature owner：backend giving service。
- Payment capability owner：payment gateway adapter。
- App surface：Giving entry and history。
- Admin surface：finance and reconciliation pages。
- Source of truth owner：backend giving records from verified Stripe events。

## Source Of Truth

后端拥有：

- pending gift。
- provider session id。
- provider payment intent id。
- provider charge id（仅后端对账关联）。
- succeeded/failed/refunded 状态。
- gross amount。
- fee。
- net amount。
- payout id。
- dispute id/status/amount。
- provider event id。
- reconciliation state。
- 捐赠人（donor of record）：创建 checkout 时取自已登录会友的 canonical profile，
  之后不再改变。
- Stripe 付款人（`billingName`/`billingEmail`）：Stripe Checkout 收集的付款人姓名和
  邮箱，只供财务对账。

Stripe webhook 是最终交易事件来源。后端记录是产品内 canonical state。

Stripe 报告的付款人不是捐赠人：配偶用自己的卡奉献、或 Checkout 没有姓名时，webhook
只记录付款人，不改写 `donorName`/`donorEmail`；空白的付款人姓名或邮箱不记录，后到的
事件没有付款人信息时保留之前记录的值。年度证明按捐赠人选取和署名奉献，不受付款人影响。
奉献只能由已登录会友发起，没有访客奉献，所以不存在需要用 Stripe 姓名补全捐赠人的情况；
将来如加入访客奉献，捐赠人应在创建 checkout 时记录，而不是取自 Stripe 付款人。

## State Model

交易状态：

- `pending`
- `succeeded`
- `failed`
- `refunded`

争议状态独立于交易状态：

- `none`
- `warning`
- `open`
- `won`
- `lost`
- `closed`

对账状态：

- `unreconciled`
- `reconciled`
- `needs_review`
- `reviewed`

对账状态不是单独写入的事实，而是由后端保存的事实推出来的（`giving_finance_state.ts`），所以事件以什么顺序到达，
结果都一样：

- 有退款仍然有效、争议为 `warning`/`open`/`lost`，或所在 payout 失败：`needs_review`，不论是否已 payout；财务同工复核这些情况后为 `reviewed`。
- 否则所在 payout 已完成对账：`reconciled`。争议胜诉或退款失败后，已经 payout 的奉献因此回到 `reconciled`。
- 否则：`unreconciled`。

charge 事件只保存 charge id、手续费、净额和可用日期。对账状态不能直接修改。

标记已复核（`POST /v1/admin/giving/transactions/:transactionId/review`，要求 `giving:manage`）：

- `reviewKey` 由后端从退款金额、未了结争议和失败的 payout 生成，指明现在需要复核什么；没有时为 `null`。
- 请求带上同工看到的 `reviewKey`。它与现在的不同（打开后又有退款或争议变化，或已不需复核）时返回 409
  `giving_review_outdated`，不改动；页面刷新后重新核对。
- 复核只对当时的情况有效：`reviewKey` 一变，`reviewedAt`、`reviewedByName` 清空，奉献回到 `needs_review`
  或由 payout 决定的状态。迟到或重放的事件不改变事实，也不清除复核。
- 复核与审计行 `giving.transaction.review` 在同一事务写入；重复标记保留第一次的记录，不再写审计。
- 复核只是记录有人看过，不改变奉献、退款或争议本身，也没有撤销操作。

## Capability Contracts

使用：

- payment gateway：Stripe checkout、webhook、refund、dispute、payout event。
- audit log：财务查看、导出。基金创建和修改的审计行由 giving service 在
  改动的同一事务内写入（`giving_audit.ts`），审计写入失败时改动回滚并返回可重试的
  500；查看、列表和导出的审计由路由在答复前写入。Stripe webhook 驱动的改动不写审计行，
  以同一事务内标记为 processed 的 provider event（含 event id、类型和 payload）为记录。
- notification delivery：收据或状态提醒。

## App Surface Boundary

App 可以：

- 发起奉献 intent。
- 打开后端返回的 Stripe Checkout。
- 显示 pending/succeeded/failed/refunded 等后端状态。
- 刷新奉献历史。

App 不可以：

- 处理卡号。
- 根据 checkout success page 确认交易。
- 计算手续费、净额、payout。
- 修改交易状态。

## Admin Web Surface Boundary

管理 Web 可以：

- 查看交易，包括捐赠人和 Stripe 付款人（交易详情）。
- 查看手续费、净额、退款、争议、payout。
- 用 `giving:manage` 维护奉献基金。
- 按对账状态查看汇总。
- 用 `giving:export` 导出财务数据和生成/下载年度证明。交易 CSV 包含当前筛选匹配的每一笔
  奉献，不受页面已加载行数影响。

管理 Web 不可以直接调用 Stripe secret API 或改写最终交易状态。

奉献页面的合计、对账和交易状态都来自后端：合计是后端按当前交易筛选汇总的成功
奉献，页面用一行说明它统计的年份以及是否受交易筛选影响。交易、对账、争议、年度
证明和支付平台事件的状态，以及支付平台和内置类别，都显示本地化名称，不显示
`succeeded`、`stripe` 这类代码。

## Backend Service Boundary

Giving service 负责：

- 奉献开关 `features.givingEnabled` 关闭时，先问 settings 模块的
  `FeatureSwitches`，拒绝新的 checkout（`409 feature_disabled`，不创建 pending
  gift）。这是唯一的会友奉献写入。Stripe webhook、会友历史、基金列表、年度证明及其
  下载和后台财务不受开关影响：开关关闭前已发起的 checkout 仍按 webhook 记录完成。
- 创建 checkout session；捐赠人姓名和邮箱取自已登录会友的 canonical profile，不接受 App 传入（邮箱即 Stripe 收据地址）。
- 只使用服务端配置的 checkout success/cancel URL，不接受 App 传入的跳转 URL。
- 创建 pending gift。
- 验证 webhook signature。
- 幂等处理 provider event。
- 写入最终交易状态。
- 记录费用、净额、退款、争议、payout。
- 用 charge 的 balance transaction id 向 Stripe 回查费用、净额和可用日期；不能把缺失费用静默写成 0。
- Stripe 异步 capture 时，`charge.succeeded` 还没有 balance transaction：只保存 charge id，费用和净额由随后的
  `charge.updated` 写入。`charge.updated` 的财务数据仍不完整时返回可重试错误。
- 提供 member 和 finance 视图。会友交易读取只返回 `memberGivingTransactionSchema`（id、金额、币种、类别、状态、奉献时间）和 `memberGivingSummarySchema`；捐赠人身份、手续费、净额、payout、争议、对账状态和 provider id 只在 finance 视图中。

## Side Effects

- Stripe checkout。
- Stripe webhook。
- Postgres 写入。
- 审计。
- 通知。

## Lifecycle And Recovery

Checkout 创建后可能长期 pending，尤其是异步支付方式。Webhook 重放必须幂等。

恢复路径：

- App checkout 返回后刷新交易状态；`checkout=success` 只表示托管流程结束，
  App 应用层按创建 checkout 时返回的 `transactionId` 和发起奉献的会友在 5、15、30 秒轮询后端
  canonical state，该交易不再 pending、该会友不再是当前登录会友（登出或切换账号，不会用另一个账号的交易记录判断这笔奉献）或三次读取用完即停止；离开页面不取消轮询。
- Stripe session 创建失败时，后端把已创建的 pending gift 转为 failed。
- 创建 checkout 不带提交 ID（`clientRequestId`），也不向 Stripe 发 `Idempotency-Key`：
  答复丢失后重试会再建一笔 pending gift 和一个 Stripe session，但不会重复扣款——付款
  需要会友在 App 打开的托管页面完成，App 只打开收到的那个 session。没人打开的 session
  在 Stripe 过期，`checkout.session.expired` webhook 把那笔 pending gift 转为 failed。
  若要做成幂等，需要复用 pending gift 并给 Stripe 发 `Idempotency-Key`；Stripe 会在
  24 小时内重放第一次的答复（包括错误），并拒绝同 key 的并发请求，首个请求仍在等
  Stripe 时的重试和 Stripe 失败后的重试都要各自处理，成本与风险不相称。规则见
  [../api_standards.md](../api_standards.md) 第 12 节。
- Stripe session 已创建但本地 session id 关联中断时，签名 webhook 使用服务端写入的 transaction id metadata 找回并补齐原交易。
- webhook 失败可重试。
- provider event 重放不会重复入账。同一 event 同时投递两次、其中一次已处理完时，另一次失败不会把它改回 `failed`。
- 只有 `processed`/`ignored` event 可直接确认重复；停留在 `received` 或 `failed` 的 event 必须允许幂等重放恢复。
- 交易状态按后端单向状态机推进；迟到的 pending/failed/succeeded 事件不能覆盖已成功或已退款状态。
- checkout 成功和异步结果必须与本地 transaction 的 session identity、金额和币种一致，否则 event 进入 failed 并要求财务复核。
- 未匹配到本地交易的 provider event 必须标记 failed，不能记为 processed。
- 已失败的 provider event 在本地交易状态补齐后允许同 event id 重放恢复。
- 退款金额以 Stripe 当前状态为准：收到 `charge.refunded`、`refund.updated`、`refund.failed`（以及旧的
  `charge.refund.updated`）后，后端按 charge 读取全部退款，失败和取消的不计入。部分退款保留
  `succeeded`，全额退款为 `refunded`；退款失败时金额调低，原先全额退款的奉献恢复为 `succeeded`。
  Stripe 不保证事件顺序，按读取时间保留较新的结果。退款失败后款项退回教会的 Stripe 余额，需要用其他方式退给会友。
- 争议同样以 Stripe 当前状态为准：收到任一 `charge.dispute.*` 事件后，后端在事务外按 payment intent 读取全部争议，
  按读取时间保留较新的结果，所以迟到的 `created`/`updated` 不会重新打开已结束的争议。有多个争议时记录最需要处理的
  一个（`open`、`warning`、`lost`、`won`、`closed` 依次），争议金额为未了结争议（前三种）之和。Stripe 没有返回争议时
  返回可重试的 `provider_finance_unavailable`。
- charge webhook 先保存 Stripe charge id；收到 `payout.reconciliation_completed` 后，adapter 按 payout 分页读取 balance transactions（银行卡为 `charge` 类型，ACH 为 `payment` 类型），giving service 保存该 payout 的全部 charge id（`giving_payout_charges`）并关联已知的奉献。payout 先到、某笔奉献的 charge 事件后到时，保存 charge id 的同时补上关联。
- `payout.failed` 使该 payout 的奉献进入 `needs_review`，包括之后才关联的；一笔奉献都没有匹配到的 payout 事件保持 failed，由 Stripe 重发或调查后重放。

Stripe webhook endpoint 必须订阅后端处理的全部事件：

- `checkout.session.completed`、`checkout.session.async_payment_succeeded`、
  `checkout.session.async_payment_failed`、`checkout.session.expired`、`payment_intent.payment_failed`。
- `charge.succeeded`、`charge.updated`：缺少 `charge.updated` 时，异步 capture 的奉献没有费用和净额。
- `charge.refunded`、`refund.updated`、`refund.failed`：缺少后两个时，退款失败不会通知后端。
- `charge.dispute.created`、`charge.dispute.updated`、`charge.dispute.closed`：缺少 `closed` 时，胜诉的奉献一直停留在 `needs_review`。
- `payout.reconciliation_completed`、`payout.failed`：缺少前者时，奉献不会成为 `reconciled`。

使用 restricted key 时，除创建 checkout session 外，还需要读取 balance transactions、refunds 和 disputes 的权限。

## Error Model

稳定错误：

- `feature_disabled`：奉献开关已关闭，新 checkout 被拒绝；App 显示"此功能目前已关闭"
  并刷新公开设置。
- `giving_amount_invalid`
- `checkout_session_failed`
- `payment_pending`
- `payment_failed`
- `webhook_signature_invalid`
- `webhook_duplicate`
- `provider_event_unhandled`
- `provider_event_transaction_mismatch`
- `provider_finance_unavailable`
- `finance_permission_denied`

## Main Logic Chain

```text
App requests checkout
-> backend validates member, amount, category
-> backend creates pending gift
-> payment gateway creates Stripe Checkout Session
-> App opens checkout
-> Stripe sends webhook
-> backend verifies signature and idempotency
-> giving service records final transaction state
-> App/admin Web refresh canonical state
```

## Failure Chains

必须验证：

- checkout 创建失败。
- 奉献开关在会友打开奉献页后关闭：checkout 被拒绝，已发起的 checkout 仍完成。
- 用户取消 checkout。
- 异步支付 pending。
- webhook 重放。
- 付款人与捐赠人不同，或 Stripe 未提供付款人姓名/邮箱。
- webhook 乱序或未匹配本地交易。
- provider event 缺少稳定 event id、checkout session id，或金额/币种与本地交易不一致。
- webhook 签名失败。
- 退款。
- 争议。
- payout 未匹配。

## Verification Checklist

- App success page 不确认交易。
- 奉献开关关闭时新 checkout 被拒绝且不写入，webhook、历史和年度证明照常（路由测试、
  Postgres 集成测试和 App 测试）。
- Webhook 处理幂等。
- 费用和净额不影响会友奉献总额。
- 财务访问有权限和审计。
- Provider secrets 不进入前端。

## Related Docs

- [../domains/giving_finance.md](../domains/giving_finance.md)
- [../capabilities/payment_gateway.md](../capabilities/payment_gateway.md)
- [../domains/audit_log.md](../domains/audit_log.md)
- [annual_statement.md](annual_statement.md)
