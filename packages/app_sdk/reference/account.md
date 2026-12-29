# 登录与账号

由 `bun run generate` 生成，不要手改。

| 请求 | 用途 | 登录 |
| --- | --- | --- |
| [`GET /v1/member/auth/registration-settings`](#getmemberauthregistrationsettings) | 读取注册规则：是否开放、是否验证邮箱、是否要审核 | 不用登录 |
| [`POST /v1/member/auth/register`](#postmemberauthregister) | 注册新账号 | 不用登录 |
| [`POST /v1/member/auth/verify-code`](#postmemberauthverifycode) | 提交注册验证码 | 不用登录 |
| [`POST /v1/member/auth/login`](#postmemberauthlogin) | 用邮箱和密码登录 | 不用登录 |
| [`POST /v1/member/auth/firebase`](#postmemberauthfirebase) | 用 Google 或 Apple 登录 | 不用登录 |
| [`GET /v1/member/auth/me`](#getmemberauthme) | 读取当前会友，也用来确认登录还有效 | 必须登录 |
| [`POST /v1/member/auth/logout`](#postmemberauthlogout) | 退出登录，让当前凭证失效 | 必须登录 |
| [`POST /v1/member/auth/password-reset/request`](#postmemberauthpasswordresetrequest) | 请求重设密码的验证码 | 不用登录 |
| [`POST /v1/member/auth/password-reset/confirm`](#postmemberauthpasswordresetconfirm) | 用验证码设置新密码 | 不用登录 |
| [`PATCH /v1/member/profile`](#patchmemberprofile) | 修改自己的资料 | 必须登录 |
| [`DELETE /v1/member/account`](#deletememberaccount) | 注销自己的账号 | 必须登录 |
| [`POST /v1/public/account-deletion/request`](#postpublicaccountdeletionrequest) | 在网站上请求注销账号的验证码 | 不用登录 |
| [`POST /v1/public/account-deletion/confirm`](#postpublicaccountdeletionconfirm) | 在网站上用验证码确认注销 | 不用登录 |

## getMemberAuthRegistrationSettings

`GET /v1/member/auth/registration-settings` · 不用登录

读取注册规则：是否开放、是否验证邮箱、是否要审核。

`data`：

[MemberRegistrationSettings](#memberregistrationsettings)

## postMemberAuthRegister

`POST /v1/member/auth/register` · 不用登录

注册新账号。

看 `status`：`signed_in` 已登录；`pending_email_verification` 要输入邮件里的验证码；`pending_approval` 等教会审核。

发送：

[MemberAuthRegisterRequest](#memberauthregisterrequest)

`data`：

[MemberAuthRegisterResponse](#memberauthregisterresponse)

## postMemberAuthVerifyCode

`POST /v1/member/auth/verify-code` · 不用登录

提交注册验证码。

同一个验证码最多错 5 次，之后要重新注册拿新的。

发送：

[MemberAuthVerifyCodeRequest](#memberauthverifycoderequest)

`data`：

[MemberAuthVerifyCodeResponse](#memberauthverifycoderesponse)

## postMemberAuthLogin

`POST /v1/member/auth/login` · 不用登录

用邮箱和密码登录。

密码正确但还在等审核时返回 `403 member_pending_approval`；密码错误返回 `401 member_credentials_invalid`。

发送：

[MemberAuthLoginRequest](#memberauthloginrequest)

`data`：

[MemberAuthSession](#memberauthsession)

## postMemberAuthFirebase

`POST /v1/member/auth/firebase` · 不用登录

用 Google 或 Apple 登录。

`idToken` 是 Firebase 刚签发的短期凭证。

发送：

[MemberFirebaseAuthRequest](#memberfirebaseauthrequest)

`data`：

[MemberFirebaseAuthResponse](#memberfirebaseauthresponse)

## getMemberAuthMe

`GET /v1/member/auth/me` · 必须登录

读取当前会友，也用来确认登录还有效。

`data`：

[MemberAuthMeResponse](#memberauthmeresponse)

## postMemberAuthLogout

`POST /v1/member/auth/logout` · 必须登录

退出登录，让当前凭证失效。

`data`：

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `accepted` | 是或否 | 是 |

## postMemberAuthPasswordResetRequest

`POST /v1/member/auth/password-reset/request` · 不用登录

请求重设密码的验证码。

邮箱不存在时回答也一样，不会透露谁有账号。

发送：

[MemberPasswordResetRequest](#memberpasswordresetrequest)

`data`：

[MemberPasswordResetRequestResponse](#memberpasswordresetrequestresponse)

## postMemberAuthPasswordResetConfirm

`POST /v1/member/auth/password-reset/confirm` · 不用登录

用验证码设置新密码。

成功后所有设备都要重新登录。

发送：

[MemberPasswordResetConfirmRequest](#memberpasswordresetconfirmrequest)

`data`：

[MemberPasswordResetConfirmResponse](#memberpasswordresetconfirmresponse)

## patchMemberProfile

`PATCH /v1/member/profile` · 必须登录

修改自己的资料。

只发改过的字段。

发送：

[MemberSelfUpdateRequest](#memberselfupdaterequest)

`data`：

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `member` | [MemberProfile](#memberprofile) | 是 |

## deleteMemberAccount

`DELETE /v1/member/account` · 必须登录

注销自己的账号。

不能撤销。没收到答复时再请求一次，返回 401 就是已经注销。

`data`：

[MemberAccountDeletionResponse](#memberaccountdeletionresponse)

## postPublicAccountDeletionRequest

`POST /v1/public/account-deletion/request` · 不用登录

在网站上请求注销账号的验证码。

发送：

[MemberAccountDeletionRequest](#memberaccountdeletionrequest)

`data`：

[MemberPasswordResetRequestResponse](#memberpasswordresetrequestresponse)

## postPublicAccountDeletionConfirm

`POST /v1/public/account-deletion/confirm` · 不用登录

在网站上用验证码确认注销。

发送：

[MemberAccountDeletionConfirmRequest](#memberaccountdeletionconfirmrequest)

`data`：

[MemberAccountDeletionResponse](#memberaccountdeletionresponse)

## 数据结构

### MemberRegistrationSettings

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `mode` | [MemberRegistrationMode](#memberregistrationmode)，默认 `"open"` |  |
| `requireEmailVerification` | 是或否，默认 `true` |  |
| `requireAdminApproval` | 是或否，默认 `false` |  |
| `helpText` | 文字 |  |

### MemberAuthRegisterRequest

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `email` | 文字（邮箱） | 是 |
| `displayName` | 文字（至少 1 字，最多 120 字） |  |
| `password` | 文字（至少 8 字） | 是 |

### MemberAuthRegisterResponse

{ `status`: `"signed_in"`；`session`: [MemberAuthLoginResponse](#memberauthloginresponse)；`registrationSettings`: [MemberRegistrationSettings](#memberregistrationsettings) } 或 { `status`: `"pending_email_verification"`；`codeRequest`: [MemberAuthRequestCodeResponse](#memberauthrequestcoderesponse)；`registrationSettings`: [MemberRegistrationSettings](#memberregistrationsettings) } 或 [MemberAuthPendingApprovalResponse](#memberauthpendingapprovalresponse)

### MemberAuthVerifyCodeRequest

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `challengeId` | 文字（UUID） | 是 |
| `code` | 文字（至少 4 字，最多 12 字） | 是 |
| `displayName` | 文字（至少 1 字，最多 120 字） |  |

### MemberAuthVerifyCodeResponse

[MemberAuthSession](#memberauthsession) 或 [MemberAuthPendingApprovalResponse](#memberauthpendingapprovalresponse)

### MemberAuthLoginRequest

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `email` | 文字（邮箱） | 是 |
| `password` | 文字（至少 1 字） | 是 |

### MemberAuthSession

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `accessToken` | 文字 | 是 |
| `expiresInSeconds` | 整数（大于 0） | 是 |
| `member` | [MemberProfile](#memberprofile) | 是 |

### MemberFirebaseAuthRequest

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `idToken` | 文字（至少 1 字） | 是 |

### MemberFirebaseAuthResponse

{ `status`: `"signed_in"`；`session`: [MemberAuthSession](#memberauthsession)；`provider`: [MemberFederatedAuthProvider](#memberfederatedauthprovider)；`registrationSettings`: [MemberRegistrationSettings](#memberregistrationsettings) } 或 { `status`: `"pending_approval"`；`member`: [MemberProfile](#memberprofile)；`registrationSettings`: [MemberRegistrationSettings](#memberregistrationsettings)；`provider`: [MemberFederatedAuthProvider](#memberfederatedauthprovider) }

### MemberAuthMeResponse

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `member` | [MemberProfile](#memberprofile) | 是 |

### MemberPasswordResetRequest

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `email` | 文字（邮箱） | 是 |

### MemberPasswordResetRequestResponse

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `accepted` | `true` | 是 |
| `challengeId` | 文字 | 是 |
| `delivery` | `"email"` | 是 |
| `maskedEmail` | 文字 | 是 |
| `expiresInSeconds` | 整数（大于 0） | 是 |
| `resendAfterSeconds` | 整数（不小于 0） | 是 |
| `devCode` | 文字 或 空 |  |

### MemberPasswordResetConfirmRequest

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `challengeId` | 文字（UUID） | 是 |
| `code` | 文字（至少 4 字，最多 12 字） | 是 |
| `password` | 文字（至少 8 字） | 是 |

### MemberPasswordResetConfirmResponse

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `accepted` | `true` | 是 |

### MemberSelfUpdateRequest

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `displayName` | 文字（至少 1 字，最多 120 字） |  |
| `phone` | 文字（最多 40 字） 或 空 |  |
| `address` | 文字（最多 240 字） 或 空 |  |
| `faithStartYear` | 整数（不小于 1900，不大于 2100） 或 空 |  |
| `baptizedYear` | 整数（不小于 1900，不大于 2100） 或 空 |  |
| `joinedChurchAt` | 文字（日期） 或 空 |  |
| `emergencyContactName` | 文字（最多 120 字） 或 空 |  |
| `emergencyContactPhone` | 文字（最多 60 字） 或 空 |  |
| `appLocale` | `en`、`es`、`zh-Hans`、`zh-Hant` |  |

### MemberProfile

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `id` | 文字 | 是 |
| `email` | 文字（邮箱） | 是 |
| `displayName` | 文字 | 是 |
| `phone` | 文字，默认 `null` 或 空 |  |
| `address` | 文字，默认 `null` 或 空 |  |
| `faithStartYear` | 整数 或 空 |  |
| `baptizedYear` | 整数 或 空 |  |
| `joinedChurchAt` | 文字（日期） 或 空 |  |
| `emergencyContactName` | 文字，默认 `null` 或 空 |  |
| `emergencyContactPhone` | 文字，默认 `null` 或 空 |  |
| `status` | [MemberStatus](#memberstatus)，默认 `"active"` |  |
| `roles` | 列表：[MemberRole](#memberrole) |  |
| `appLocale` | `en`、`es`、`zh-Hans`、`zh-Hant` |  |
| `fellowshipGroupId` | 文字，默认 `null` 或 空 |  |
| `notificationSettings` | [MemberNotificationSettingsUpdateRequest](#membernotificationsettingsupdaterequest) | 是 |
| `createdAt` | 文字 | 是 |
| `updatedAt` | 文字 | 是 |

### MemberAccountDeletionResponse

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `accepted` | `true` | 是 |

### MemberAccountDeletionRequest

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `email` | 文字（邮箱，最多 254 字） | 是 |

### MemberAccountDeletionConfirmRequest

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `challengeId` | 文字（UUID） | 是 |
| `code` | 文字（至少 4 字，最多 12 字） | 是 |

### MemberRegistrationMode

`open`、`closed`、`admin_only`

### MemberAuthLoginResponse

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `accessToken` | 文字 | 是 |
| `expiresInSeconds` | 整数（大于 0） | 是 |
| `member` | [MemberProfile](#memberprofile) | 是 |

### MemberAuthRequestCodeResponse

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `accepted` | 是或否 | 是 |
| `challengeId` | 文字 | 是 |
| `delivery` | `"email"` | 是 |
| `maskedEmail` | 文字 | 是 |
| `expiresInSeconds` | 整数（大于 0） | 是 |
| `resendAfterSeconds` | 整数（不小于 0） | 是 |
| `devCode` | 文字 或 空 |  |

### MemberAuthPendingApprovalResponse

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `status` | `"pending_approval"` | 是 |
| `member` | [MemberProfile](#memberprofile) | 是 |
| `registrationSettings` | [MemberRegistrationSettings](#memberregistrationsettings) | 是 |

### MemberFederatedAuthProvider

`google`、`apple`

### MemberStatus

`active`、`inactive`、`pending`、`blocked`

### MemberRole

`member`、`leader`、`pastor`

### MemberNotificationSettingsUpdateRequest

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `weeklyBulletin` | 是或否，默认 `true` |  |
| `sermonPublished` | 是或否，默认 `true` |  |
| `lifePostPublished` | 是或否，默认 `true` |  |
| `prayerUpdates` | 是或否，默认 `false` |  |
