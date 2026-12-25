# Error Model

状态：结构化错误契约

错误是产品和架构模型，不是临时字符串。错误必须帮助系统回答：发生了什么、谁拥有修复、能否恢复、下一步是什么。

## 1. Required Fields

重要错误应包含：

- `code`：稳定错误码。
- `category`：错误类别。
- `sourceLayer`：surface、feature、domain、capability、repository、external、unknown。
- `message`：用户或管理员可理解信息。
- `recoverable`：是否可恢复。
- `retryable`：是否可重试。
- `evidence`：诊断证据，后端总是带 `requestId`。
- `nextAction`：下一步动作。
- `details`：结构化补充信息，例如请求校验的字段错误；5xx 时为空。

API JSON 使用 camelCase 字段名。文档中讨论概念时可以写 source layer
或 next action，但接口、SDK 和测试必须保留 `sourceLayer` 与 `nextAction`。
后端错误响应的形状是 `packages/api_contracts/src/envelope.ts` 的
`apiErrorSchema`：`{ error: {...}, requestId }`。没有路由的路径也返回这个形状，
code 为 `route_not_found`。

## 2. Categories

`category` 的取值是契约 `packages/api_contracts/src/envelope.ts` 的
`apiErrorCategories`：`apiErrorSchema` 拒绝其他值，`AppErrorOptions.category`
（必填）和错误处理器用同一个类型，新类别在 typecheck 时失败。新增类别要先改
契约和本节。App 的 `ApiErrorCategory` 和 `ApiErrorSourceLayer`
（`api_error.dart`）列出同样的值，`bun run check:mobile-error-codes` 比对；
运行中遇到 App 不认识的类别读成 `unknown`，辅助方法只看状态码。

App 的 `ApiError` 和 admin Web 的 `ApiRequestError` 用 `isNotFound`、
`isAuthenticationRequired`、`isPermissionDenied`、`isValidationFailure`、
`isStateConflict`、`isConfigurationMissing`、`isCapabilityFailure`（admin Web
另有 `isRateLimited`）读取下面的通用类别。前五个和 `isRateLimited` 也认
对应的 HTTP 状态（404、401、403、400、409、429），所以 409 的
`validation_error` 同时是 `isValidationFailure` 和 `isStateConflict`。App 不认
`unexpected_response`（没有后端错误体的回答，状态来自代理或门户页）的状态；
`route_not_found` 不算 `isNotFound`（App 比所连后端新，不是资源不存在）。

后端发出的通用类别：

| category | HTTP | 例子 |
| --- | --- | --- |
| `validation_error` | 400，少数 409、413、415 | `validation_failed`（请求校验）、`bad_request`、功能输入错误；`serving_time_range_invalid`（409）、`media_image_too_large`（413）、`media_image_unsupported_type`（415） |
| `authentication_required` | 401 | `auth_required`、`admin_session_invalid`、`member_session_invalid` |
| `permission_denied` | 403 | `forbidden`、`admin_permission_denied`、`reading_plan_permission_denied` |
| `not_found` | 404 | `route_not_found`、`member_not_found`、`statement_not_ready` |
| `state_conflict` | 409，少数 400 | `event_capacity_full`、`feature_disabled`（功能开关已关闭）、`content_localization_source_changed`、`group_attendance_invalid` |
| `rate_limited` | 429 | `admin_auth_rate_limit_exceeded`、`member_auth_rate_limit_exceeded`、`anonymous_write_rate_limit_exceeded`、`ai_rate_limited` |
| `external_dependency_failed` | 502、503 | 支付、邮件、推送、对象存储 provider 失败（`object_upload_failed`、`object_read_failed`：对象存储读不出，不是对象不存在）；看板依赖的服务失败（`analytics_build_failed`） |
| `configuration_missing` | 503 | provider 未配置，例如 `member_email_verification_unavailable` |
| `internal_error` | 500 | `internal_error`：未处理的异常；`checkout_session_failed`：待处理捐献交易写入失败 |
| `request_failed` | 其他 4xx | 后端兜底，例如 Fastify 自身的 413、415 |

409 的输入错误按含义分：请求本身要改（结束时间早于开始时间、缺少更正原因、
引用无效、超出课程课时）是 `validation_error`；当前状态不允许（所选资料已不
存在、成员不是活跃小组成员）是 `state_conflict`。

功能用稳定的 `code` 扩展，而不是新类别，例如 `event_capacity_full`
属于 `state_conflict`。AI capability 有自己的子类别，也在
`apiErrorCategories` 中：`provider_disabled`、`provider_misconfigured`
（503，`sourceLayer: capability`）、`provider_request_failed`、
`provider_timeout`、`provider_network_failed`、`provider_response_invalid`
（502、504，`sourceLayer: external`）和 `ai_budget`（429，token 额度用完，
`sourceLayer: capability`）。客户端的 `isCapabilityFailure` 认
`sourceLayer: capability` 或 `external_dependency_failed`，不认
`sourceLayer: external` 的四个 provider 类别；App 的 AI 文案
（`ai_error_messages.dart`）把这四个类别也显示为"AI 服务没有响应"，
provider 未配置由 `code` 判断。

不是 `AppError` 的错误（Fastify 自身的请求错误、未处理的异常）由
`backend/src/shared/http/error-handler.ts` 按状态码给出 code 和类别：
400 `bad_request`/`validation_error`，401 `auth_required`/`authentication_required`，
403 `forbidden`/`permission_denied`，404 `not_found`/`not_found`，
409 `request_failed`/`state_conflict`，其他 4xx `request_failed`/`request_failed`，
5xx `internal_error`/`internal_error`。

App 自己生成的类别（后端从不发出）：没有后端错误体时，
`apps/mobile/lib/core/api/api_client_support.dart` 生成：

- `network`：`network_request_failed`（请求没有得到回答，可重试），或
  `unexpected_response` 且状态为 408、429、5xx（可重试）。
- `request_failed`：`unexpected_response` 且为其他状态，不重试。与后端兜底
  同名，含义相同：请求失败，没有更具体的原因。

`network` 不在 `apiErrorCategories` 中。详见
[Errors and Transport SDK](../sdk/errors.md)。

## 3. Validation And Server Faults

- 路由用 `parseRequest`（`backend/src/shared/http/request_validation.ts`）校验
  请求的 body、query、path params 和 header。失败返回 `400 validation_failed`，
  `sourceLayer: surface`，`details` 带字段错误。
- 数据库拒收请求里的值（不是 UUID 的 id、超出列范围的数字、NUL 字符、半个
  emoji、公元 0 年的时间，见 `backend/src/shared/db/invalid_input.ts`）同样是请求的错误：`400
  validation_failed`，`details` 为空，日志记警告。被拒的值在请求里找不到时，它是
  服务端自己构造的，按服务端故障返回 `500 internal_error` 并写入错误日志。两种
  日志都带 SQLSTATE、已知的表和列、语句参数号，不带原值。核对引用是否存在
  时（小组材料、成长路径的任务和来源），这样的 id 按“不存在”处理，仍返回该功能
  自己的错误码。
- 路由之前就被 Fastify 拒绝的请求（例如路径里不完整的 `%` 转义）也用同一个错误
  envelope：`400 bad_request`。
- 服务端加载或构造的数据用普通 `schema.parse` 检查。失败说明存储数据偏离
  契约，是服务端故障：写入错误日志，返回 `500 internal_error`，`details` 为空。
- 5xx 的 `message` 一律是 `Internal server error.`，`details` 一律为空；
  `code`、`category`、`retryable` 保留。`AppError` 的 `details`（例如 provider
  或存储 driver 的原始错误文本）只随错误日志写入（`error-handler.ts`）。
  5xx 的 `evidence` 只带 `requestId` 和结构化诊断 id（`provider`、`sermonId`
  等），不放 provider 的原始错误文本。
- 共享 HTTP 层自己给出的错误码（`validation_failed`、`route_not_found`，以及
  错误处理器对非 `AppError` 按状态给出的 `bad_request`、`auth_required`、
  `forbidden`、`not_found`、`request_failed`、`internal_error`）只在契约的
  `genericApiErrorCodes`（`envelope.ts`）定义一次：`parseRequest` 和
  `error-handler.ts` 从它取值，按状态取码的函数返回 `GenericApiErrorCode`，
  另写一个码 typecheck 失败。这些码的 `message` 是开发者文本，客户端显示
  自己的文案；App 的 `ApiError.developerTextCodes` 与它相同，
  `bun run check:mobile-error-codes` 比对两边。

## 4. Surface Rule

Surface 可以改写文案，但不能吞掉错误结构。UI 必须能从结构化错误得到：

- 是否显示重试。
- 是否要求登录。
- 是否提示联系管理员。
- 是否提示稍后查看。
- 是否刷新 canonical state。

## 5. Diagnostics Rule

高风险错误必须带诊断证据：

- request id。
- actor id。
- resource id。
- provider event id。
- job id。
- state before/after。
- timestamp。

敏感数据不能直接写进错误消息或普通日志。后端 5xx 用请求的 `reqId`
写错误日志；请求日志只记方法、不带 query 的路径、request id、状态码和耗时，
见 [privacy_security.md](../privacy_security.md) 的 Logging Rules。
