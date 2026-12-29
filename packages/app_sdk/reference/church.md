# 教会信息与图片

由 `bun run generate` 生成，不要手改。

| 请求 | 用途 | 登录 |
| --- | --- | --- |
| [`GET /v1/settings/public`](#getsettingspublic) | 读取公开设置：教会名称、联系方式、功能开关 | 不用登录 |
| [`GET /v1/public/worship`](#getpublicworship) | 读取每周主日崇拜：下一次、直播和回放 | 不用登录 |
| [`GET /v1/public/landing`](#getpubliclanding) | 读取官网首页内容 | 不用登录 |
| [`GET /v1/public/events`](#getpublicevents) | 读取官网近期活动 | 不用登录 |
| [`GET /v1/public/events/:eventId`](#getpubliceventsbyeventid) | 读取官网一个活动和活动回顾 | 不用登录 |
| [`GET /v1/public/event-recaps`](#getpubliceventrecaps) | 读取往期活动回顾 | 不用登录 |
| [`GET /v1/media/:mediaId/content`](#getmediabymediaidcontent) | 读取公开图片 | 不用登录 |
| [`GET /v1/health`](#gethealth) | 检查后端是否正常 | 不用登录 |

## getSettingsPublic

`GET /v1/settings/public` · 不用登录

读取公开设置：教会名称、联系方式、功能开关。

查询参数：

| 名称 | 类型 | 必填 |
| --- | --- | --- |
| `category` | 文字 |  |
| `query` | 文字 |  |
| `limit` | 整数（大于 0，不大于 200），默认 `100` |  |

`data`：

[AppSettingListResponse](#appsettinglistresponse)

## getPublicWorship

`GET /v1/public/worship` · 不用登录

读取每周主日崇拜：下一次、直播和回放。

`data`：

[PublicWorshipResponse](#publicworshipresponse)

## getPublicLanding

`GET /v1/public/landing` · 不用登录

读取官网首页内容。

查询参数：

| 名称 | 类型 | 必填 |
| --- | --- | --- |
| `locale` | [SupportedLocale](#supportedlocale)，默认 `"zh-Hans"` |  |

`data`：

[PublicLandingResponse](#publiclandingresponse)

## getPublicEvents

`GET /v1/public/events` · 不用登录

读取官网近期活动。

查询参数：

| 名称 | 类型 | 必填 |
| --- | --- | --- |
| `locale` | [SupportedLocale](#supportedlocale)，默认 `"zh-Hans"` |  |

`data`：

[PublicEventListResponse](#publiceventlistresponse)

## getPublicEventsByEventId

`GET /v1/public/events/:eventId` · 不用登录

读取官网一个活动和活动回顾。

查询参数：

| 名称 | 类型 | 必填 |
| --- | --- | --- |
| `locale` | [SupportedLocale](#supportedlocale)，默认 `"zh-Hans"` |  |

`data`：

[PublicEvent](#publicevent)

## getPublicEventRecaps

`GET /v1/public/event-recaps` · 不用登录

读取往期活动回顾。

查询参数：

| 名称 | 类型 | 必填 |
| --- | --- | --- |
| `locale` | [SupportedLocale](#supportedlocale)，默认 `"zh-Hans"` |  |
| `cursor` | [UuidListCursor](#uuidlistcursor) |  |
| `limit` | 整数（不小于 1，不大于 50），默认 `12` |  |

`data`：

[PublicEventRecapListResponse](#publiceventrecaplistresponse)

## getMediaByMediaIdContent

`GET /v1/media/:mediaId/content` · 不用登录

读取公开图片。

内容里已经带完整网址，直接使用即可。

查询参数：

| 名称 | 类型 | 必填 |
| --- | --- | --- |
| `size` | `full`、`preview` |  |

回答是文件（`image/*`），不是 JSON。

## getHealth

`GET /v1/health` · 不用登录

检查后端是否正常。

`data`：

[HealthResponse](#healthresponse)

## 数据结构

### AppSettingListResponse

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `items` | 列表：[AppSetting](#appsetting) | 是 |

### PublicWorshipResponse

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `worship` | [PublicWorship](#publicworship) 或 空 | 是 |

### SupportedLocale

`en`、`es`、`zh-Hans`、`zh-Hant`

### PublicLandingResponse

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `locale` | [SupportedLocale](#supportedlocale) | 是 |
| `timeZone` | 文字（至少 1 字） | 是 |
| `identity` | [PublicLandingIdentity](#publiclandingidentity) | 是 |
| `hero` | [PublicLandingHero](#publiclandinghero) | 是 |
| `mission` | [PublicLandingMissionSection](#publiclandingmissionsection) | 是 |
| `service` | [PublicLandingServiceSection](#publiclandingservicesection) | 是 |
| `schedule` | [PublicLandingScheduleSection](#publiclandingschedulesection) | 是 |
| `people` | [PublicLandingPeopleSection](#publiclandingpeoplesection) | 是 |
| `events` | [PublicLandingEventsSection](#publiclandingeventssection) | 是 |
| `gallery` | [PublicLandingGallerySection](#publiclandinggallerysection) | 是 |
| `entrance` | [PublicLandingEntranceSection](#publiclandingentrancesection) | 是 |
| `app` | [PublicLandingAppSection](#publiclandingappsection) | 是 |
| `contact` | [PublicLandingContactSection](#publiclandingcontactsection) | 是 |
| `footerActions` | 列表：[PublicLandingAction](#publiclandingaction) | 是 |
| `updatedAt` | 文字 | 是 |
| `givingOpen` | 是或否 | 是 |
| `appDownloads` | [PublicAppDownloads](#publicappdownloads) | 是 |
| `social` | [PublicSocialAccounts](#publicsocialaccounts) | 是 |

### PublicEventListResponse

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `items` | 列表：[PublicLandingEvent](#publiclandingevent) | 是 |

### PublicEvent

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `id` | 文字 | 是 |
| `title` | 文字 | 是 |
| `summary` | 文字 | 是 |
| `startsAt` | 文字（时间） 或 空 | 是 |
| `endsAt` | 文字（时间） 或 空 | 是 |
| `location` | 文字 | 是 |
| `imageUrl` | 文字 或 空 | 是 |
| `ctaLabel` | 文字 或 空 | 是 |
| `ctaUrl` | 文字 或 空 | 是 |
| `sort` | [SortValue](#sortvalue) |  |
| `body` | 文字 | 是 |
| `recap` | [PublicEventRecap](#publiceventrecap) 或 空 | 是 |
| `registrationEnabled` | 是或否 | 是 |
| `registrationDeadline` | 文字（时间） 或 空 | 是 |

### UuidListCursor

文字

### PublicEventRecapListResponse

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `items` | 列表：[PublicEventRecapCard](#publiceventrecapcard) | 是 |
| `nextCursor` | 文字 或 空 | 是 |

### HealthResponse

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `ok` | 是或否 | 是 |
| `service` | 文字 | 是 |
| `data` | { `mode`: `mock`、`postgres`；`databaseConfigured`: 是或否；`databaseReady`: 是或否 } | 是 |
| `timestamp` | 文字 | 是 |

### AppSetting

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `key` | 文字 | 是 |
| `category` | 文字 | 是 |
| `label` | 文字 | 是 |
| `description` | 文字 |  |
| `value` | 任意 |  |
| `updatedAt` | 文字 | 是 |

### PublicWorship

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `channelUrl` | 文字 或 空 | 是 |
| `next` | [PublicWorshipService](#publicworshipservice) | 是 |
| `latest` | [PublicWorshipService](#publicworshipservice) 或 空 | 是 |

### PublicLandingIdentity

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `name` | 文字 | 是 |
| `englishName` | 文字 | 是 |
| `brandMark` | 文字 | 是 |
| `logoUrl` | 文字 | 是 |
| `mission` | 文字 | 是 |
| `welcome` | 文字 | 是 |

### PublicLandingHero

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `kicker` | 文字 | 是 |
| `title` | 文字 | 是 |
| `mission` | 文字 | 是 |
| `body` | 文字 | 是 |
| `imageUrl` | 文字 | 是 |
| `imageMediaId` | 文字（UUID） 或 空 |  |
| `primaryActions` | 列表：[PublicLandingAction](#publiclandingaction) | 是 |

### PublicLandingMissionSection

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `eyebrow` | 文字 | 是 |
| `title` | 文字 | 是 |
| `body` | 文字 | 是 |
| `pillars` | 列表：[PublicLandingPillar](#publiclandingpillar) | 是 |

### PublicLandingServiceSection

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `eyebrow` | 文字 | 是 |
| `title` | 文字 | 是 |
| `body` | 文字 | 是 |
| `imageUrl` | 文字 | 是 |
| `imageMediaId` | 文字（UUID） 或 空 |  |
| `facts` | 列表：[PublicLandingFact](#publiclandingfact) | 是 |
| `actions` | 列表：[PublicLandingAction](#publiclandingaction) | 是 |

### PublicLandingScheduleSection

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `eyebrow` | 文字 | 是 |
| `title` | 文字 | 是 |
| `body` | 文字 | 是 |
| `items` | 列表：[PublicLandingScheduleItem](#publiclandingscheduleitem) | 是 |

### PublicLandingPeopleSection

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `eyebrow` | 文字 | 是 |
| `title` | 文字 | 是 |
| `body` | 文字 | 是 |
| `items` | 列表：[PublicLandingPerson](#publiclandingperson) | 是 |

### PublicLandingEventsSection

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `eyebrow` | 文字 | 是 |
| `title` | 文字 | 是 |
| `body` | 文字 | 是 |
| `emptyText` | 文字 | 是 |
| `maxItems` | 整数（不小于 1，不大于 12），默认 `6` |  |
| `items` | 列表：[PublicLandingEvent](#publiclandingevent) | 是 |

### PublicLandingGallerySection

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `eyebrow` | 文字 | 是 |
| `title` | 文字 | 是 |
| `body` | 文字 | 是 |
| `items` | 列表：[PublicLandingGalleryItem](#publiclandinggalleryitem) | 是 |

### PublicLandingEntranceSection

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `eyebrow` | 文字 | 是 |
| `title` | 文字 | 是 |
| `body` | 文字 | 是 |
| `actions` | 列表：[PublicLandingAction](#publiclandingaction) | 是 |

### PublicLandingAppSection

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `eyebrow` | 文字 | 是 |
| `title` | 文字 | 是 |
| `body` | 文字 | 是 |
| `previewTitle` | 文字 | 是 |
| `previewItems` | 列表：文字 | 是 |
| `highlights` | 列表：[PublicLandingPillar](#publiclandingpillar) | 是 |
| `actions` | 列表：[PublicLandingAction](#publiclandingaction) | 是 |

### PublicLandingContactSection

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `eyebrow` | 文字 | 是 |
| `title` | 文字 | 是 |
| `body` | 文字 | 是 |
| `address` | 文字 | 是 |
| `links` | 列表：[PublicLandingAction](#publiclandingaction) | 是 |
| `copyright` | 文字 | 是 |

### PublicLandingAction

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `id` | 文字 | 是 |
| `title` | 文字 | 是 |
| `subtitle` | 文字，默认 `null` 或 空 |  |
| `href` | 文字 | 是 |
| `iconName` | 文字 | 是 |
| `kind` | [PublicLandingActionKind](#publiclandingactionkind) | 是 |
| `target` | [PublicLandingActionTarget](#publiclandingactiontarget)，默认 `"same_tab"` |  |
| `sort` | [SortValue](#sortvalue) |  |

### PublicAppDownloads

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `appStoreUrl` | 文字 或 空 | 是 |
| `googlePlayUrl` | 文字 或 空 | 是 |
| `androidTest` | [PublicAndroidTestApp](#publicandroidtestapp) 或 空 | 是 |

### PublicSocialAccounts

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `youtubeUrl` | 文字 或 空 | 是 |
| `facebookUrl` | 文字 或 空 | 是 |
| `instagramUrl` | 文字 或 空 | 是 |
| `wechatId` | 文字 或 空 | 是 |

### PublicLandingEvent

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `id` | 文字 | 是 |
| `title` | 文字 | 是 |
| `summary` | 文字 | 是 |
| `startsAt` | 文字（时间） 或 空 | 是 |
| `endsAt` | 文字（时间） 或 空 | 是 |
| `location` | 文字 | 是 |
| `imageUrl` | 文字 或 空 | 是 |
| `ctaLabel` | 文字 或 空 | 是 |
| `ctaUrl` | 文字 或 空 | 是 |
| `sort` | [SortValue](#sortvalue) |  |

### SortValue

整数（不小于 0，不大于 2147483647），默认 `0`

### PublicEventRecap

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `body` | 文字 | 是 |
| `summary` | 文字 | 是 |
| `coverUrl` | 文字 或 空 | 是 |
| `photos` | 列表：[PublicEventRecapPhoto](#publiceventrecapphoto) | 是 |
| `youtubeVideoId` | 文字 或 空 | 是 |
| `albumUrl` | 文字 或 空 | 是 |

### PublicEventRecapCard

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `id` | 文字 | 是 |
| `title` | 文字 | 是 |
| `summary` | 文字 | 是 |
| `happenedAt` | 文字（时间） | 是 |
| `location` | 文字 | 是 |
| `imageUrl` | 文字 或 空 | 是 |
| `photoCount` | 整数（不小于 0） | 是 |

### PublicWorshipService

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `startsAt` | 文字（时间） | 是 |
| `endsAt` | 文字（时间） | 是 |
| `youtubeVideoId` | 文字 或 空 | 是 |

### PublicLandingPillar

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `title` | 文字 | 是 |
| `body` | 文字 | 是 |
| `iconName` | 文字 | 是 |
| `sort` | [SortValue](#sortvalue) |  |

### PublicLandingFact

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `id` | 文字 | 是 |
| `label` | 文字 | 是 |
| `iconName` | 文字 | 是 |
| `sort` | [SortValue](#sortvalue) |  |

### PublicLandingScheduleItem

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `id` | 文字（至少 1 字） | 是 |
| `title` | 文字（至少 1 字） | 是 |
| `dayLabel` | 文字（至少 1 字） | 是 |
| `timeLabel` | 文字（至少 1 字） | 是 |
| `location` | 文字 | 是 |
| `detail` | 文字 |  |
| `iconName` | 文字，默认 `"mdi-calendar-heart"` |  |
| `sort` | [SortValue](#sortvalue) |  |

### PublicLandingPerson

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `id` | 文字（至少 1 字） | 是 |
| `name` | 文字（至少 1 字） | 是 |
| `role` | 文字（至少 1 字） | 是 |
| `summary` | 文字 | 是 |
| `imageUrl` | 文字 |  |
| `imageMediaId` | 文字（UUID） 或 空 |  |
| `sort` | [SortValue](#sortvalue) |  |

### PublicLandingGalleryItem

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `id` | 文字（至少 1 字） | 是 |
| `mediaId` | 文字（UUID） 或 空 |  |
| `imageUrl` | 文字 |  |
| `altText` | 文字 |  |
| `title` | 文字 |  |
| `body` | 文字 |  |
| `sort` | [SortValue](#sortvalue) |  |

### PublicLandingActionKind

`anchor`、`external_link`、`map`、`phone`、`email`

### PublicLandingActionTarget

`same_tab`、`new_tab`

### PublicAndroidTestApp

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `version` | 文字 | 是 |
| `sizeBytes` | 整数（大于 0） | 是 |
| `url` | 文字（网址） | 是 |

### PublicEventRecapPhoto

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `id` | 文字 | 是 |
| `url` | 文字 | 是 |
| `previewUrl` | 文字 | 是 |
| `caption` | 文字 | 是 |
