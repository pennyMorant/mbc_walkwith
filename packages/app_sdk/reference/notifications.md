# 通知

由 `bun run generate` 生成，不要手改。

| 请求 | 用途 | 登录 |
| --- | --- | --- |
| [`PUT /v1/app/devices/push-token`](#putappdevicespushtoken) | 登记访客设备，接收公开通知 | 不用登录 |
| [`POST /v1/app/devices/push-token/revoke`](#postappdevicespushtokenrevoke) | 取消访客设备的登记 | 不用登录 |
| [`PUT /v1/member/devices/push-token`](#putmemberdevicespushtoken) | 把设备登记给当前会友 | 必须登录 |
| [`POST /v1/member/devices/push-token/revoke`](#postmemberdevicespushtokenrevoke) | 取消当前会友的设备登记 | 必须登录 |
| [`GET /v1/member/notifications`](#getmembernotifications) | 读取收件箱 | 必须登录 |
| [`PATCH /v1/member/notifications/:notificationId/read`](#patchmembernotificationsbynotificationidread) | 把一条通知标为已读 | 必须登录 |
| [`PATCH /v1/member/notifications/read-all`](#patchmembernotificationsreadall) | 全部标为已读 | 必须登录 |
| [`PATCH /v1/member/notifications/:notificationId/archive`](#patchmembernotificationsbynotificationidarchive) | 移除一条通知 | 必须登录 |
| [`PATCH /v1/member/notifications/archive-all`](#patchmembernotificationsarchiveall) | 移除全部通知 | 必须登录 |
| [`PATCH /v1/member/preferences/notifications`](#patchmemberpreferencesnotifications) | 修改想收哪些通知 | 必须登录 |

## putAppDevicesPushToken

`PUT /v1/app/devices/push-token` · 不用登录

登记访客设备，接收公开通知。

发送：

[UpsertMemberPushDeviceRequest](#upsertmemberpushdevicerequest)

`data`：

[MemberPushDeviceResponse](#memberpushdeviceresponse)

## postAppDevicesPushTokenRevoke

`POST /v1/app/devices/push-token/revoke` · 不用登录

取消访客设备的登记。

发送：

[RevokeMemberPushDeviceRequest](#revokememberpushdevicerequest)

`data`：

[RevokeMemberPushDeviceResponse](#revokememberpushdeviceresponse)

## putMemberDevicesPushToken

`PUT /v1/member/devices/push-token` · 必须登录

把设备登记给当前会友。

登录后、推送凭证变化后都要再登记。

发送：

[UpsertMemberPushDeviceRequest](#upsertmemberpushdevicerequest)

`data`：

[MemberPushDeviceResponse](#memberpushdeviceresponse)

## postMemberDevicesPushTokenRevoke

`POST /v1/member/devices/push-token/revoke` · 必须登录

取消当前会友的设备登记。

退出登录之前先调用。

发送：

[RevokeMemberPushDeviceRequest](#revokememberpushdevicerequest)

`data`：

[RevokeMemberPushDeviceResponse](#revokememberpushdeviceresponse)

## getMemberNotifications

`GET /v1/member/notifications` · 必须登录

读取收件箱。

查询参数：

| 名称 | 类型 | 必填 |
| --- | --- | --- |
| `limit` | 整数（不小于 1，不大于 100），默认 `50` |  |

`data`：

[MemberNotificationListResponse](#membernotificationlistresponse)

## patchMemberNotificationsByNotificationIdRead

`PATCH /v1/member/notifications/:notificationId/read` · 必须登录

把一条通知标为已读。

`data`：

[MemberNotificationItemResponse](#membernotificationitemresponse)

## patchMemberNotificationsReadAll

`PATCH /v1/member/notifications/read-all` · 必须登录

全部标为已读。

`data`：

[MemberNotificationReadAllResponse](#membernotificationreadallresponse)

## patchMemberNotificationsByNotificationIdArchive

`PATCH /v1/member/notifications/:notificationId/archive` · 必须登录

移除一条通知。

`data`：

[MemberNotificationItemResponse](#membernotificationitemresponse)

## patchMemberNotificationsArchiveAll

`PATCH /v1/member/notifications/archive-all` · 必须登录

移除全部通知。

`data`：

[MemberNotificationArchiveAllResponse](#membernotificationarchiveallresponse)

## patchMemberPreferencesNotifications

`PATCH /v1/member/preferences/notifications` · 必须登录

修改想收哪些通知。

发送：

[MemberNotificationSettingsUpdateRequest](#membernotificationsettingsupdaterequest)

`data`：

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `member` | [MemberProfile](#memberprofile) | 是 |

## 数据结构

### UpsertMemberPushDeviceRequest

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `installationId` | 文字（至少 1 字，最多 200 字） | 是 |
| `platform` | [PushDevicePlatform](#pushdeviceplatform) | 是 |
| `provider` | [PushDeviceProvider](#pushdeviceprovider)，默认 `"fcm"` |  |
| `pushToken` | 文字（至少 16 字，最多 4096 字） | 是 |
| `permissionStatus` | [PushPermissionStatus](#pushpermissionstatus) | 是 |
| `locale` | 文字（至少 2 字，最多 32 字），默认 `"en"` |  |
| `appVersion` | 文字（至少 1 字，最多 64 字） 或 空 |  |

### MemberPushDeviceResponse

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `accepted` | 是或否 | 是 |
| `device` | [MemberPushDevice](#memberpushdevice) | 是 |

### RevokeMemberPushDeviceRequest

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `installationId` | 文字（至少 1 字，最多 200 字） | 是 |

### RevokeMemberPushDeviceResponse

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `accepted` | 是或否 | 是 |

### MemberNotificationListResponse

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `items` | 列表：[MemberNotificationItem](#membernotificationitem) | 是 |
| `unreadCount` | 整数（不小于 0） | 是 |

### MemberNotificationItemResponse

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `item` | [MemberNotificationItem](#membernotificationitem) 或 空 | 是 |

### MemberNotificationReadAllResponse

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `updatedCount` | 整数（不小于 0） | 是 |

### MemberNotificationArchiveAllResponse

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `updatedCount` | 整数（不小于 0） | 是 |

### MemberNotificationSettingsUpdateRequest

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `weeklyBulletin` | 是或否，默认 `true` |  |
| `sermonPublished` | 是或否，默认 `true` |  |
| `lifePostPublished` | 是或否，默认 `true` |  |
| `prayerUpdates` | 是或否，默认 `false` |  |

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

### PushDevicePlatform

`ios`、`android`

### PushDeviceProvider

`fcm`

### PushPermissionStatus

`authorized`、`denied`、`provisional`、`not_determined`

### MemberPushDevice

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `id` | 文字 | 是 |
| `installationId` | 文字 | 是 |
| `platform` | [PushDevicePlatform](#pushdeviceplatform) | 是 |
| `provider` | [PushDeviceProvider](#pushdeviceprovider)，默认 `"fcm"` |  |
| `pushToken` | 文字 | 是 |
| `permissionStatus` | [PushPermissionStatus](#pushpermissionstatus) | 是 |
| `locale` | 文字，默认 `"en"` |  |
| `appVersion` | 文字，默认 `null` 或 空 |  |
| `lastSeenAt` | 文字 | 是 |
| `updatedAt` | 文字 | 是 |
| `revokedAt` | 文字，默认 `null` 或 空 |  |

### MemberNotificationItem

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `id` | 文字 | 是 |
| `messageId` | 文字 | 是 |
| `type` | [NotificationType](#notificationtype) | 是 |
| `title` | 文字 | 是 |
| `body` | 文字 | 是 |
| `route` | 文字，默认 `null` 或 空 |  |
| `data` | 对象 |  |
| `readAt` | 文字，默认 `null` 或 空 |  |
| `archivedAt` | 文字，默认 `null` 或 空 |  |
| `createdAt` | 文字 | 是 |

### MemberStatus

`active`、`inactive`、`pending`、`blocked`

### MemberRole

`member`、`leader`、`pastor`

### NotificationType

`sermon_published`、`life_post_published`、`weekly_bulletin_published`、`prayer_update_published`
