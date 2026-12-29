# Church Directory

状态：后端、合同和后台已落地；App 页面等新组件库再做

## Goal

同工整理一份教会真实的名册，会友登录 App 后查阅，方便彼此认识。名册和注册账号是两份资料：没注册的人也可以在名册里，
注册了也不会自动进名册。

## Non-Goals

不做聊天、街道地址、生日、会友自己上传照片、名册导出或打印。

## Owners And Source Of Truth

- 后端 owner 是 `backend/src/modules/church-directory/`。
- `church_directory_households`（一家人或一个人：城市、`revision`）、`church_directory_people`（姓名、大人或孩子、电话、邮箱、
  显示开关、关联账号）、`church_directory_photos`（全家照或单人照）、`church_directory_imports`（已完成的导入）。
- 会员资料（`member_profile`）不受影响，关联后两边的姓名、电话和邮箱也不互相覆盖。

## State Model

谁能被会友看到只由下面几项决定：

| 字段 | 谁改 | 含义 |
| --- | --- | --- |
| `isShown` | 同工，默认关 | 本人（孩子是父母）同意后显示这个人 |
| `showsPhone`、`showsEmail` | 同工，默认开 | 显示电话、邮箱 |
| `hidesPhone`、`hidesEmail` | 本人，在 App 里 | 本人隐藏；同工改不了，保存家庭时也保留 |

- 至少显示一位大人，家庭才出现；全家照随家庭出现。
- 孩子只有名字：没有电话、邮箱、单人照和账号（合同、service 和数据库约束都检查）。

## Roles

- `directory:read`、`directory:manage`：owner、admin、pastor。
- 会友：登录即可查阅。新注册默认要先审核（`member.requireAdminApproval` 默认 `true`），所以注册会友就是教会认识的人；
  关闭审核等于让任何注册的人都能看到名册。owner、admin、pastor、content_editor 在“新会友审核”通过或拒绝（`members:approve`），仪表盘的今日待办显示等待人数。
  审核前用正确密码登录时返回 `member_pending_approval`，App 用自己的语言说明正在等待审核。
- 访客没有任何入口（`401`）。
- 总开关 `features.directoryEnabled` 关闭时，会友的名册和照片接口返回 `409 feature_disabled`；后台照常编辑。

## Main Chain

1. 同工新增家庭，或导入表格。`PUT /v1/admin/directory/households/:id` 的 id 由编辑器生成，带 `expectedRevision`（新的是 0），
   没收到答复时再存一次也不会多出一家。
2. 上传照片：浏览器缩到 1200 像素以内，后端再清除拍摄信息，存进**私有**存储，不进媒体库，也没有公开网址。
3. 本人同意后打开“在 App 显示”。
4. 会友读 `GET /v1/directory`（姓名、城市、照片编号；按显示的人排序，顺序不透露谁没显示），打开一家时读 `GET /v1/directory/households/:id`（电话和邮箱）。
   照片只经 `GET /v1/directory/photos/:id` 带登录读取，`no-store`。

## Linking An Account

- 名册里的邮箱和某个账号**已验证**的邮箱相同时，后台提示，由同工确认才关联；也可以按姓名查找。一个账号最多关联一个人。
- 关联后本人用 `GET/PATCH /v1/me/directory` 查看自己的资料和隐藏电话、邮箱。
- 关联结束时（取消关联、改成孩子、注销账号），本人隐藏的项目变成同工的“不显示”，不会因此露出来。

## Import

- 一行一人，“家庭”栏相同的是一家；认识中、英、西文标题，逗号、分号或制表符分隔。模板由后台按界面语言生成。
- 预览（`/import/preview`）逐行列出问题（格子对不上、两栏同一内容、中文变成问号等）；有任何问题就不能导入，不猜测。
  认不出的栏会列出来，不导入。和现有的人同名、同电话或同邮箱的家庭标出来，默认不勾选。
- 导入时后端重新读文件，所有家庭在一个事务里加入；同一个 `importId`
  再发一次返回第一次的结果；选的家庭不同时返回 `409 idempotency_conflict`，重新选文件后再导入。
- “在 App 显示”栏空白等于不显示。

## Side Effects

- 每次修改、照片、关联、导入和本人的隐藏设置都在同一事务里写审计（`directory_household.*`）：只写人数和改了哪几项，
  不写姓名、电话、邮箱或城市。
- 换掉、移除的照片在同一事务里登记清理任务，随后立即删除，失败由媒体清理重试。清理前核对照片是否还在用（`church_directory_photos`）。

## Failure And Recovery

| 错误 | 处理 |
| --- | --- |
| `directory_state_changed` | 别人刚改过：记下修改，关闭后重新打开再填。上一次保存其实已成功、只是没收到答复时，后台认得出来，当作已保存 |
| `directory_entry_not_found` | 已删除、未公开，或孩子不能有照片和账号 |
| `directory_account_taken` | 账号已关联另一个人 |
| `directory_photo_invalid` | 换成 5 MB 以内的 JPEG、PNG 或 WebP |
| `directory_import_invalid` | 文件还有问题，改好再选 |
| `directory_view_limit_exceeded` | 一位会友每小时最多打开 60 家，防止抄走整份名册 |

## Lifecycle

- 账号停用或封锁后立即不能查阅（每次请求都核对会话）。
- 会友注销账号：关联解除，本人不再显示；名册里的记录由教会决定去留（`endDirectoryLinkOf`）。
- 退回旧版程序期间注销的账号，名册里的人不会自动隐藏（旧版不认识名册），需要同工手动关闭显示。
- 删除家庭是真正删除，照片一起删；数据库备份到期前仍有旧数据。

## Verification

`backend/tests/church_directory.routes.test.ts`（同一组请求分别验证内存和 Postgres）、
`backend/tests/church_directory_photo_binding.integration.test.ts`、
`apps/admin_web/tests/church_directory_page.test.ts`。

## Related Docs

[Member Profile](member_profile.md)、[Member Auth](member_auth.md)、[Privacy](../domains/privacy.md)、
[Media Asset](../domains/media_asset.md)、[People SDK](../sdk/people.md)。
