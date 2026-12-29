# Email Delivery

状态：会员注册邮箱验证码已接入 Cloudflare Email Sending 和 Resend，由设置选择其一。

## Purpose

封装邮箱验证码投递，不让注册 UI 或会员 service 自行调用邮件服务商。

## Owner

`backend/src/modules/members/auth/member-email-verification.provider.ts`。

## Contract

输入为收件邮箱、一次性验证码和有效期；输出仅表示投递成功或结构化失败。provider 不创建会员、不决定注册设置，也不记录明文验证码。

## Configuration

生产环境由 `MEMBER_EMAIL_PROVIDER` 选择服务，两者都需要 `MEMBER_EMAIL_FROM`，可选 `MEMBER_EMAIL_REPLY_TO` 和 `MEMBER_EMAIL_HTTP_TIMEOUT_MS`：

- `cloudflare`：`CLOUDFLARE_EMAIL_ACCOUNT_ID`、`CLOUDFLARE_EMAIL_API_TOKEN`（只给 "Email Sending: Edit" 权限）。发件域名要先在 Cloudflare 的 Email Sending 中添加；发给任意收件人需要 Workers Paid。
- `resend`：`RESEND_API_KEY`。

`MEMBER_EMAIL_FROM` 可写成 `noreply@example.org` 或 `Church Name <noreply@example.org>`。

开发和测试环境使用显式开发 adapter，验证码只通过已有开发响应字段提供。生产未配置 provider 时，会员注册返回 `member_email_verification_unavailable`，不能返回“邮件已发送”。

## Errors

- `member_email_verification_unavailable`
- `member_email_delivery_failed`：`evidence.reason` 和日志写明原因，例如 `http_403_code_10204`（Cloudflare 的错误码）。Cloudflare 回答 200 但退回或拦下收件人时，也算失败。

## Rules

- 不记录或输出生产验证码。
- 不把 provider 密钥传给 App 或 Admin Web。
- provider 失败不创建可被用户误认为已送达的注册流程。
- 重设密码和注销账号不等待投递，也不向请求者报告失败，否则会透露邮箱属于会员；失败只写入不含邮箱和验证码的日志。

## Used By

- member profile registration。
- member password reset 和网站注销账号（`member_code_mailer.ts`）。
