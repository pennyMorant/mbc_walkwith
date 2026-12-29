# AI SDK

状态：管理 Web AI API client 规则，第一版前端接入已落地

## Scope

AI SDK 只封装 MBC WalkWith 后端 API，不封装 OpenAI、Gemini 或第三方中转站 SDK。

## Contracts

共享契约位于：

- `packages/api_contracts/src/ai.ts`

主要 DTO：

- `AdminAiDraftRequest`
- `MemberAiStudyRequest`
- `AiDraftResponse`
- `AiStatusResponse`

## Admin Web SDK

后台 API helper 应提供：

- `getAdminAiStatus()`
- `createAdminAiDraft(request)`

当前实现：

- `apps/admin_web/src/core/api/ai.ts`
- 讲道编辑页生成摘要和大纲草稿。
- 生活内容编辑页生成正文草稿。
- 生活内容发布通知区域生成通知草稿。

规则：

- 自动使用 admin bearer token。
- 遇到 `ai_provider_disabled` 或 `ai_provider_misconfigured` 时显示配置类错误。
- 生成结果只作为编辑器草稿，不直接发布。
- Admin task 与 resource type 由共享 discriminated contract 绑定：sermon task
  只接受 sermon，life post task 只接受 life post，notification task 只接受
  notification 或触发它的 life post。
- Admin AI request builder 直接复用 `aiTaskInputLimits`，统一整理 title、body、
  reference、audience、question 和 context；超长正文/context 使用有标记且不破坏
  UTF-16 surrogate pair 的节选。
- SDK 必须验证 response task 与 request task 一致；Panel 用 task、locale、input、
  resource 组成 request identity，源内容变化后不得应用旧响应。
- Admin API helper 接受共享 `AdminAiDraftRequest` discriminated union。源内容变化时
  旧请求结果立即失效，但生成入口在该请求 settle 前仍保持禁用，避免重复 provider
  调用。

## Error Handling

前端必须识别：

- `ai_provider_disabled`
- `ai_provider_misconfigured`
- `ai_provider_request_failed`
- `ai_provider_timeout`
- `ai_provider_network_failed`
- `ai_provider_response_invalid`
- `ai_task_input_required`
- `ai_rate_limited`

认证和权限错误继续走现有 auth/error SDK。

`ai_rate_limited` 会返回 `retry-after`、`x-ratelimit-limit`、
`x-ratelimit-remaining` 和 `x-ratelimit-reset` headers。前端应该提示用户稍后重试，不应在本地绕过或重放请求。

## Related Docs

- [../core/ai_contract.md](../core/ai_contract.md)
- [../capabilities/ai_provider.md](../capabilities/ai_provider.md)
- [../features/ai_content_assist.md](../features/ai_content_assist.md)
- [../features/ai_bible_study.md](../features/ai_bible_study.md)
