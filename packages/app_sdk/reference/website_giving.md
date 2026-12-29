# 网站奉献

由 `bun run generate` 生成，不要手改。

| 请求 | 用途 | 登录 |
| --- | --- | --- |
| [`GET /v1/public/giving`](#getpublicgiving) | 读取奉献用途和是否开放 | 不用登录 |
| [`POST /v1/public/giving/checkout-sessions`](#postpublicgivingcheckoutsessions) | 开始一笔奉献，前往 Stripe 付款 | 不用登录 |
| [`GET /v1/public/giving/receipt`](#getpublicgivingreceipt) | 读取付款结果和捐献单 | 不用登录 |

## getPublicGiving

`GET /v1/public/giving` · 不用登录

读取奉献用途和是否开放。

`data`：

[PublicGiving](#publicgiving)

## postPublicGivingCheckoutSessions

`POST /v1/public/giving/checkout-sessions` · 不用登录

开始一笔奉献，前往 Stripe 付款。

只给网站使用，App 里不提供付款入口。

发送：

[GivingCheckoutSessionRequest](#givingcheckoutsessionrequest)

`data`：

[GivingCheckoutSessionResponse](#givingcheckoutsessionresponse)

## getPublicGivingReceipt

`GET /v1/public/giving/receipt` · 不用登录

读取付款结果和捐献单。

查询参数：

| 名称 | 类型 | 必填 |
| --- | --- | --- |
| `session` | 文字（至少 1 字，最多 255 字） | 是 |

`data`：

[GivingReceiptResponse](#givingreceiptresponse)

## 数据结构

### PublicGiving

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `open` | 是或否 | 是 |
| `funds` | 列表：{ `id`: 文字；`name`: 文字；`description`: 文字 } | 是 |

### GivingCheckoutSessionRequest

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `amountCents` | 整数（不小于 100，不大于 10000000） | 是 |
| `currency` | 文字（至少 3 字，最多 3 字），默认 `"USD"` |  |
| `fundId` | 文字（至少 1 字，最多 80 字） |  |
| `donorName` | 文字（至少 1 字，最多 120 字） | 是 |
| `donorEmail` | 文字（邮箱，最多 254 字） | 是 |
| `donorAddress` | 文字（最多 300 字） |  |

### GivingCheckoutSessionResponse

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `provider` | `"stripe"` | 是 |
| `checkoutSessionId` | 文字 | 是 |
| `checkoutUrl` | 文字（网址） | 是 |
| `transactionId` | 文字 | 是 |

### GivingReceiptResponse

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `status` | `processing`、`paid`、`failed`、`refunded` | 是 |
| `receipt` | { `number`: 文字；`donorName`: 文字；`donorEmail`: 文字 或 空；`donorAddress`: 文字；`amountCents`: 整数；`currency`: 文字；`fundName`: 文字 或 空；`givenAt`: 文字；`churchTaxId`: 文字 } 或 空 | 是 |
