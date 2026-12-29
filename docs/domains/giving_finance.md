# Giving Finance

状态：奉献财务领域规则

## Purpose

定义奉献金额、手续费、净额、退款、争议、payout、对账和年度证明金额之间的关系。

## Source Of Truth

Stripe webhook 事件经过后端验证和幂等处理后，写入后端 giving records。后端记录是产品内 canonical state。

## Money Fields

- gross amount：会友奉献总额。
- fee amount：支付平台手续费。
- net amount：扣费后净额。
- refund amount：退款金额。
- dispute amount：争议金额。
- received amount：教会实际留下的金额。成功的奉献减去退款和败诉的争议款，未付款为 0；不扣手续费，
  未了结的争议不扣。
- payout id：平台打款批次。

## Rules

- 所有合计（会友合计、后台合计和类别、基金、首页指标）、年度证明和捐献单都只算 received amount，
  规则在 `receivedAmountCents`（`giving_calculations.ts`），Postgres 聚合用同一规则的 `receivedAmount`。
  全部退回的奉献不计笔数。对账页另外列出 gross、fee、net、退款和争议。
- 奉献属于哪一年按 `church.timezone` 判断，与捐献单上的日期一致。
- 手续费和净额属于财务对账，不从会友证明中扣除。
- App success page 不能确认交易。
- Webhook 必须幂等。
- `pending -> succeeded|failed`、`succeeded -> refunded` 是正常推进；provider 已创建 session 但本地请求超时的补偿记录允许由签名 paid event 执行 `failed -> succeeded` 恢复。相同状态可幂等重放，其他倒退转换必须忽略并保留 canonical 状态。
- provider checkout session id 和 payment intent id 在同一 provider 内必须唯一。
- provider charge id 在同一 provider 内必须唯一，只用于把 Stripe balance transaction/payout 关联到 canonical gift。
- fee 和 net 来自 Stripe charge 对应的 balance transaction；charge webhook 只给出 balance transaction id 时，payment adapter 必须回查，不能用 gross 猜 net。
- balance transaction 的 gross、currency 和 `net = gross - fee` 必须与 canonical gift 一致；不一致时 provider event 失败并进入财务调查，不能跨币种混记。
- net 表示原 charge 扣除支付手续费后的净额；累计退款额单独记录，不能因部分或全额退款无依据地把 net 归零。
- 部分退款不改变 gift 的 confirmed 状态；全额退款才进入 `refunded`。退款有效期间奉献为 `needs_review`，复核后为 `reviewed`；退款失败、不再有效后，恢复为 payout 决定的状态。
- payout 只在 `payout.reconciliation_completed` 后按 Stripe payout balance transactions 关联；`payout.failed` 使该 payout 的记录进入 `needs_review`。
- 对账状态由退款、争议和 payout 三类事实推出，与事件到达顺序无关：有有效退款、未了结或败诉的争议、或 payout 失败为 `needs_review`，财务同工复核后为 `reviewed`，这些事实再有变化就重新需要复核；否则 payout 已对账为 `reconciled`，其余为 `unreconciled`。
- 退款、争议、payout 必须可追踪。
- 财务查看和导出必须有权限和审计。

## Used By

- giving_flow。
- annual_statement。
- admin finance reconciliation。
