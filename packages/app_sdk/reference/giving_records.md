# 奉献记录

由 `bun run generate` 生成，不要手改。

| 请求 | 用途 | 登录 |
| --- | --- | --- |
| [`GET /v1/member/giving/transactions`](#getmembergivingtransactions) | 读取自己的奉献记录和合计 | 必须登录 |
| [`GET /v1/member/giving/statements`](#getmembergivingstatements) | 读取自己的年度证明列表 | 必须登录 |
| [`GET /v1/member/giving/statements/:year`](#getmembergivingstatementsbyyear) | 读取某一年的年度证明 | 必须登录 |
| [`GET /v1/member/giving/statements/:year/download`](#getmembergivingstatementsbyyeardownload) | 下载年度证明（CSV 和 PDF） | 必须登录 |

## getMemberGivingTransactions

`GET /v1/member/giving/transactions` · 必须登录

读取自己的奉献记录和合计。

查询参数：

| 名称 | 类型 | 必填 |
| --- | --- | --- |
| `year` | 整数（不小于 2000，不大于 2100） |  |
| `status` | [GivingTransactionStatus](#givingtransactionstatus) |  |
| `category` | 文字 |  |
| `cursor` | [ListCursor](#listcursor) |  |
| `limit` | 整数（大于 0，不大于 100），默认 `20` |  |

`data`：

[MemberGivingTransactionListResponse](#membergivingtransactionlistresponse)

## getMemberGivingStatements

`GET /v1/member/giving/statements` · 必须登录

读取自己的年度证明列表。

查询参数：

| 名称 | 类型 | 必填 |
| --- | --- | --- |
| `year` | 整数（不小于 2000，不大于 2100） |  |
| `status` | [GivingStatementStatus](#givingstatementstatus) |  |
| `cursor` | [UuidListCursor](#uuidlistcursor) |  |
| `limit` | 整数（大于 0，不大于 100），默认 `20` |  |

`data`：

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `items` | 列表：[GivingStatementView](#givingstatementview) | 是 |
| `nextCursor` | 文字 或 空 | 是 |

## getMemberGivingStatementsByYear

`GET /v1/member/giving/statements/:year` · 必须登录

读取某一年的年度证明。

还没生成时返回 `404 statement_not_ready`。

`data`：

[GivingStatementView](#givingstatementview)

## getMemberGivingStatementsByYearDownload

`GET /v1/member/giving/statements/:year/download` · 必须登录

下载年度证明（CSV 和 PDF）。

`pdfBase64` 是 PDF 内容。属于财务资料，只放临时文件夹，用完删除。

`data`：

[GivingExportResponse](#givingexportresponse)

## 数据结构

### GivingTransactionStatus

`pending`、`succeeded`、`failed`、`refunded`

### ListCursor

文字

### MemberGivingTransactionListResponse

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `items` | 列表：[MemberGivingTransaction](#membergivingtransaction) | 是 |
| `nextCursor` | 文字 或 空 | 是 |
| `summary` | [MemberGivingSummary](#membergivingsummary) | 是 |

### GivingStatementStatus

`pending`、`ready`、`sent`、`failed`

### UuidListCursor

文字

### GivingStatementView

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `id` | 文字 | 是 |
| `userId` | 文字，默认 `null` 或 空 |  |
| `donorName` | 文字 |  |
| `donorEmail` | 文字，默认 `null` 或 空 |  |
| `taxYear` | 整数 | 是 |
| `totalAmountCents` | 整数 | 是 |
| `currency` | 文字，默认 `"USD"` |  |
| `status` | [GivingStatementStatus](#givingstatementstatus) | 是 |
| `generatedAt` | 文字，默认 `null` 或 空 |  |
| `updatedAt` | 文字 | 是 |
| `outdated` | 是或否 | 是 |
| `downloadAvailable` | 是或否 | 是 |

### GivingExportResponse

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `filename` | 文字 | 是 |
| `contentType` | 文字 | 是 |
| `csv` | 文字 | 是 |
| `pdfBase64` | 文字 |  |

### MemberGivingTransaction

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `id` | 文字 | 是 |
| `amountCents` | 整数 | 是 |
| `currency` | 文字，默认 `"USD"` |  |
| `category` | 文字 | 是 |
| `status` | [GivingTransactionStatus](#givingtransactionstatus) | 是 |
| `givenAt` | 文字 | 是 |
| `receivedAmountCents` | 整数（不小于 0） | 是 |

### MemberGivingSummary

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `year` | 整数 或 空 | 是 |
| `totalAmountCents` | 整数 | 是 |
| `transactionCount` | 整数 | 是 |
| `currency` | 文字 | 是 |
