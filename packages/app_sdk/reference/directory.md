# 教会通讯录

由 `bun run generate` 生成，不要手改。

| 请求 | 用途 | 登录 |
| --- | --- | --- |
| [`GET /v1/directory`](#getdirectory) | 读取通讯录：姓名、城市、照片编号 | 必须登录 |
| [`GET /v1/directory/households/:householdId`](#getdirectoryhouseholdsbyhouseholdid) | 打开一家，读取电话和邮箱 | 必须登录 |
| [`GET /v1/directory/photos/:photoId`](#getdirectoryphotosbyphotoid) | 读取通讯录照片 | 必须登录 |
| [`GET /v1/me/directory`](#getmedirectory) | 读取自己在通讯录里的资料 | 必须登录 |
| [`PATCH /v1/me/directory`](#patchmedirectory) | 隐藏或显示自己的电话、邮箱 | 必须登录 |

## getDirectory

`GET /v1/directory` · 必须登录

读取通讯录：姓名、城市、照片编号。

只有同意公开的人。不要长期存在手机里。关闭时返回 `409 feature_disabled`。

`data`：

[MemberDirectoryResponse](#memberdirectoryresponse)

## getDirectoryHouseholdsByHouseholdId

`GET /v1/directory/households/:householdId` · 必须登录

打开一家，读取电话和邮箱。

每位会友每小时最多 60 家，超过返回 429。没公开的项目是 null。

`data`：

[MemberDirectoryHouseholdDetail](#memberdirectoryhouseholddetail)

## getDirectoryPhotosByPhotoId

`GET /v1/directory/photos/:photoId` · 必须登录

读取通讯录照片。

要带登录凭证，不能把网址直接交给不带凭证的图片控件。

回答是文件（`image/*`），不是 JSON。

## getMeDirectory

`GET /v1/me/directory` · 必须登录

读取自己在通讯录里的资料。

同工还没关联账号时 `entry` 是 null。

`data`：

[MyDirectoryEntryResponse](#mydirectoryentryresponse)

## patchMeDirectory

`PATCH /v1/me/directory` · 必须登录

隐藏或显示自己的电话、邮箱。

发送：

[MyDirectoryPrivacyRequest](#mydirectoryprivacyrequest)

`data`：

[MyDirectoryEntryResponse](#mydirectoryentryresponse)

## 数据结构

### MemberDirectoryResponse

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `households` | 列表：[MemberDirectoryHousehold](#memberdirectoryhousehold) | 是 |

### MemberDirectoryHouseholdDetail

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `id` | 文字（UUID） | 是 |
| `city` | 文字 | 是 |
| `photoId` | 文字（UUID） 或 空 | 是 |
| `people` | 列表：{ `id`: 文字（UUID）；`nameZh`: 文字；`nameEn`: 文字；`isChild`: 是或否；`photoId`: 文字（UUID） 或 空；`phone`: 文字 或 空；`email`: 文字 或 空 } | 是 |

### MyDirectoryEntryResponse

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `entry` | { `nameZh`: 文字；`nameEn`: 文字；`isShown`: 是或否；`phone`: 文字；`email`: 文字；`hidesPhone`: 是或否；`hidesEmail`: 是或否 } 或 空 | 是 |

### MyDirectoryPrivacyRequest

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `hidesPhone` | 是或否 |  |
| `hidesEmail` | 是或否 |  |

### MemberDirectoryHousehold

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `id` | 文字（UUID） | 是 |
| `city` | 文字 | 是 |
| `photoId` | 文字（UUID） 或 空 | 是 |
| `people` | 列表：[MemberDirectoryPerson](#memberdirectoryperson) | 是 |

### MemberDirectoryPerson

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `id` | 文字（UUID） | 是 |
| `nameZh` | 文字 | 是 |
| `nameEn` | 文字 | 是 |
| `isChild` | 是或否 | 是 |
| `photoId` | 文字（UUID） 或 空 | 是 |
