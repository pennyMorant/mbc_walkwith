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

Backend historical diagnostics can store `result.error` with the same shape.
It is not an active VPS processing lifecycle contract; current sermon
processing runs locally and uploads reviewed packages to the backend.

## 2. Categories

`apiErrorSchema` 只要求 `category` 是字符串；本节是取值约定。App 的
`ApiError` 和 admin Web 的 `ApiRequestError` 用 `isNotFound`、
`isAuthenticationRequired`、`isPermissionDenied`、`isValidationFailure`、
`isStateConflict`、`isConfigurationMissing`、`isCapabilityFailure`（admin Web
另有 `isRateLimited`）读取下面的通用类别；类别不在其中时按 HTTP 状态判断。

后端发出的通用类别：

| category | HTTP | 例子 |
| --- | --- | --- |
| `validation_error` | 400 | `validation_failed`（请求校验）、`bad_request`、功能输入错误 |
| `authentication_required` | 401 | `auth_required`、`admin_session_invalid`、`member_session_invalid` |
| `permission_denied` | 403 | `forbidden`、`admin_permission_denied` |
| `not_found` | 404 | `route_not_found`、`member_not_found`、`statement_not_ready` |
| `state_conflict` | 409，少数 400 | `event_capacity_full`、`job_cancel_invalid_state` |
| `rate_limited` | 429 | `admin_auth_rate_limit_exceeded`、`anonymous_write_rate_limit_exceeded`、`ai_rate_limited` |
| `external_dependency_failed` | 502、503 | 支付、邮件、推送、对象存储 provider 失败 |
| `configuration_missing` | 503 | provider 未配置，例如 `member_email_verification_unavailable` |
| `internal_error` | 500 | `internal_error`：未处理的异常 |
| `request_failed` | 其他 4xx | 后端兜底，例如 Fastify 的 413、415 |

功能用稳定的 `code` 扩展，而不是新类别，例如 `event_capacity_full`
属于 `state_conflict`。AI capability 有自己的子类别：
`provider_disabled`、`provider_misconfigured`、`provider_request_failed`、
`provider_timeout`、`provider_network_failed`、`provider_response_invalid`
（`sourceLayer` 为 `capability`，客户端按 `isCapabilityFailure` 处理）和
`ai_budget`（429，token 额度用完）。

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

详见 [Errors and Transport SDK](../sdk/errors.md)。

仍在发出的非通用值（客户端按 HTTP 状态判断，待收敛到上表）：

- `validation`、`validation_failed`：多个功能的输入错误，部分为 409。
- `permission`：`reading_plan_permission_denied`、`sermon_discussion_visibility_denied`。
- `conflict`：`content_localization_source_changed`。
- `retry_exhausted`：`member_auth_rate_limit_exceeded`（429）。
- `repository_write_failed`、`dependency_failure`、`external_failure`：
  `checkout_session_failed`（500）、`analytics_build_failed`（503）、
  `object_upload_failed`（502）。

## 3. Validation And Server Faults

- 路由用 `parseRequest`（`backend/src/shared/http/request_validation.ts`）校验
  请求的 body、query、path params 和 header。失败返回 `400 validation_failed`，
  `sourceLayer: surface`，`details` 带字段错误。
- 服务端加载或构造的数据用普通 `schema.parse` 检查。失败说明存储数据偏离
  契约，是服务端故障：写入错误日志，返回 `500 internal_error`，`details` 为空。
- 5xx 的 `message` 一律是 `Internal server error.`；`code`、`category` 保留，
  内部细节只进服务端日志。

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
