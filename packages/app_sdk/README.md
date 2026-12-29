# MBC WalkWith App SDK

写给 App 和其他客户端的开发者：怎么连接后端、有哪些接口、出错怎么办。

| 文件 | 用途 |
| --- | --- |
| 本文 | 所有接口共用的规则，先看这里 |
| [reference/](reference/README.md) | 104 个接口的参数和返回内容 |
| [reference/errors.md](reference/errors.md) | 全部错误码和处理办法 |
| [openapi.json](openapi.json) | 机器可读的规范（OpenAPI 3.1），可以导入 Postman，也可以生成代码 |

后台管理接口（`/v1/admin/*`）不在这里，它们只给后台网页使用。

**这些内容不会过期**：参考和 `openapi.json` 从后端自己的合同生成，后端每次测试都拿真实的请求和回答来核对；
对不上时测试不通过。

## 1. 快速开始

所有地址都以 `https://<教会的网址>/v1` 开头。本机开发时是 `http://localhost:3020/v1`，安卓模拟器里是
`http://10.0.2.2:3020/v1`。正式版本只能用 https。

```sh
# 不用登录：读取最近的讲道
curl -H "accept-language: zh-Hans" "https://example.com/v1/sermons?limit=4"

# 登录，拿到凭证
curl -X POST "https://example.com/v1/member/auth/login" \
  -H "content-type: application/json" \
  -d '{"email":"member@example.com","password":"<密码>"}'

# 带凭证读取自己的资料
curl -H "authorization: Bearer <accessToken>" "https://example.com/v1/member/auth/me"
```

## 2. 请求和回答的格式

请求内容和回答都是 JSON。成功时：

```json
{ "data": { }, "meta": { } }
```

真正的内容在 `data`。参考里“`data`”下面写的就是它。文件（照片、音频）直接返回文件本身。

请求头：

| 名称 | 什么时候带 |
| --- | --- |
| `content-type: application/json` | 发送内容时 |
| `authorization: Bearer <accessToken>` | 已登录时，每个请求都带 |
| `accept-language` | 每个请求都带：`en`、`es`、`zh-Hans` 或 `zh-Hant` |
| `x-external-user-id` | 访客写入内容时，见第 4 节 |
| `x-request-id` | 建议带，每次请求一个新的编号，方便查日志 |

**多出来的字段要忽略**。后端更新后可能多返回一些内容，旧版 App 不能因此出错。

## 3. 登录

- 登录、注册、验证码和 Google/Apple 登录成功后都给一个 `accessToken`，有效期 30 天，没有续期接口：过期后重新登录。
- 凭证只放在系统的安全存储里（iOS 钥匙串、安卓加密存储），不写进日志、普通设置或备份。
- 新注册的人默认要等教会审核。注册时返回 `pending_approval`；审核前登录返回 `403 member_pending_approval`。
- 打开 App 时用 `GET /v1/member/auth/me` 确认登录还有效。
- 带了凭证却收到 `401`，并且内容是第 6 节的错误格式：清除本机登录，回到访客状态。没有网络、`5xx`，
  或收到的不是这种格式（例如酒店 Wi-Fi 的登录页面）时**不能**退出登录。
- 退出时先取消推送登记（`/member/devices/push-token/revoke`），再调用 `/member/auth/logout`，最后清除本机资料。

## 4. 访客

访客是正式用户：读经、讲道、公开活动和代祷都不用登录。

参考里写“访客和会友都可以”的接口，没带凭证时按访客处理。访客要保存自己的东西（听到哪里、读经计划、心得）时，带上
`x-external-user-id`：App 第一次打开时生成一个，以后一直用它。格式是 `ext_` 加 8 到 128 个字母、数字、`-` 或 `_`，
内容要随机，不能用手机号、邮箱或设备编号。

凭证失效时，这些接口的**读取**按访客回答；**写入**返回 `401`，不会存到访客名下。

## 5. 列表和分页

列表返回 `items` 和 `nextCursor`。还有下一页时，把 `nextCursor` 原样放进 `cursor` 参数再请求；`null` 就是最后一页。

- 不要拆开或拼接 `cursor`，它的内容可能改变。
- 每页数量用 `limit`，上限见各接口。
- 翻页时内容可能正在变，同一项可能出现两次，按 `id` 去掉重复的。

## 6. 出错时

```json
{
  "error": {
    "code": "event_capacity_full",
    "category": "state_conflict",
    "message": "Event registration is full.",
    "retryable": false,
    "nextAction": "refresh"
  },
  "requestId": "..."
}
```

1. **不要显示 `message`**。它是给开发者看的英文。按 `code` 用用户的语言说明，全部错误码见
   [errors.md](reference/errors.md)。
2. 遇到不认识的 `code`，按 `category` 说明；连 `category` 也不认识时，显示页面自己的通用提示。
3. `retryable` 是 `true` 才能自动再试。
4. `nextAction` 是 `refresh` 时，页面上的内容已经旧了：重新读取，再让用户决定。
5. `429` 时，等 `retry-after` 头里写的秒数。
6. `validation_failed` 说明 App 发的内容不合规则，这是 App 的错误，要上报；字段名在 `details.fieldErrors`。
7. 上报时只带 `code`、状态和 `requestId`，不带用户填写的内容。

| 状态 | 意思 |
| --- | --- |
| 400 | 请求不合规则 |
| 401 | 没登录、登录失效，或密码、验证码不对 |
| 403 | 没有权限 |
| 404 | 不存在，或不给这个人看 |
| 409 | 和现在的状态冲突 |
| 429 | 太频繁 |
| 5xx | 后端或外部服务故障 |

## 7. 防止重复提交

代祷、关怀、心得、讨论回应、新朋友和可服事时间的提交要带 `clientRequestId`（UUID）：

- 打开表单时生成一个，**没收到答复再发时用同一个**，后端就不会存两份。
- 提交成功后，下一次提交换新的。
- 返回 `409 idempotency_conflict`：这个编号已经用在别的内容上，第一次的已经收到。告诉用户，要再提交就换新编号。

报名、取消报名、标为已读等可以放心重发，结果一样。

## 8. 时间和语言

- 时间是带时区的 ISO 8601（`2026-12-27T18:30:00.000Z`），显示时换成手机的时区。
- 只有日期的字段是 `2026-12-27`，是教会当地的日期，不要换时区。
- 文字的上限按去掉首尾空白后的长度计算（`openapi.json` 里标为 `x-trim`），一个表情符号算两个以上。
- 选项类的值（例如 `status`）只用来判断，不直接显示。App 只认识参考里列出的值，
  收到别的值会当作读取失败，所以后端加新值有先后顺序，见第 10 节。
- 讲道、生活内容、周报和讨论问题按 `accept-language` 返回译文，没有译文时返回原文。

## 9. 隐私

| 内容 | 可以存在手机里吗 |
| --- | --- |
| 公开讲道、公开活动 | 可以 |
| 自己的读经进度、报名 | 可以，按账号分开；退出登录后不再显示 |
| 登录凭证 | 只放安全存储 |
| 通讯录、代祷内容、关怀请求 | 不长期保存 |
| 奉献记录、年度证明 | 不保存；PDF 只放临时文件夹，用完删除 |

App 里只能查看奉献记录，不提供付款入口；付款接口只给网站使用。

## 10. 版本和更新

- 地址里的 `/v1` 不变期间，后端**只增加**，不删除、不改名、不改变意思：已经装在手机上的旧版 App 要能继续使用。
- 需要新接口时，**先更新后端，再发布 App**。
- **给回答里的选项加新值是例外**（例如多一种活动状态）：已安装的 App 不认识它，那一页会读取失败。要先发布认识新值的
  App，等大家更新后，后端才开始使用它。App 仓库的检查会指出两边不同的值。
- 新版 App 连到旧版后端时，不存在的接口返回 `404 route_not_found`，按“暂时不可用”处理，不要当成内容被删除。
- `package.json` 里的版本号：增加接口或字段时加第二位；真的不得不做不兼容改动时加第一位，并写明旧版 App 怎么办。

## 11. App 仓库怎么使用

App 仓库 `mbc_walkwith_app` 保存一份本目录的指南、参考和 `openapi.json`（在它的 `sdk/`）。它的检查会拿里面的字数上限、
错误分类和接口清单来核对 App 代码。

后端改了接口以后，在 App 仓库运行（参数是本机的后端仓库）：

```sh
bash tool/update_sdk.sh ../mbc_walkwith_open_source
bash tool/check.sh
```

检查会指出 App 里需要跟着改的地方。

## 12. 修改这份 SDK（后端开发者）

1. 数据结构在 `packages/api_contracts`，接口登记在本目录的 `src/*_operations.ts`，错误码在 `src/errors.ts`。
2. 运行 `bun run generate` 重新生成参考和 `openapi.json`，不要手改它们。
3. `bun run check`（仓库根目录）会检查：每个客户端接口都已登记、生成的文件是最新的；后端测试会检查每个请求、回答和错误码都和这里写的一样
   （`backend/tests/sdk_answer_check.ts`）。
