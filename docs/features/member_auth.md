# Member Auth

状态：独立认证页面、密码恢复与 Firebase 联合登录闭环已接入

## Goal

让访客以清晰、可恢复且不泄漏账号状态的方式登录、注册和重设密码；认证不是 Mine 资料页的子功能。

## Owners

- App feature owner：App 仓库的 `lib/features/member_auth/`。
- Backend owner：`backend/src/modules/members/auth/`。
- Source of truth：后端用户、会员资料、password credential、session 与 challenge。

## App Flow

`/auth/login` 在同一页收集邮箱和密码：先在本地校验邮箱和密码不为空，再调用 repository 登录，不请求后端探测账号是否存在。注册、邮箱验证和密码恢复各自使用根级二级路由。Mine 与其他受保护入口只打开登录路由。

登录入口都是 push，返回即以访客身份回到原页面。重设密码成功后回到打开恢复页的登录页，填入重设的邮箱并清空密码；恢复页下面不是登录页时，由登录页替换恢复页，下面的页面保留。认证页面始终显示返回按钮：下面没有页面时（如由链接直接打开）返回到 Mine，请求进行中不离开。

认证页面使用统一的居中 MD3 壳层、filled 输入框和共享 `AppButton`。登录页提供密码可见性、忘记密码、提交 loading、行内错误状态、联合登录入口，以及开放注册时的注册切换；密码恢复和邮箱验证页以可点击账号行显示当前邮箱。认证路由使用短距离淡入位移动画，键盘出现时页面通过滚动与底部 inset 保持操作可达。

Google 与 Apple 登录由 Firebase Auth 完成客户端身份验证。App 只把短期 Firebase ID Token 交给 `MemberSessionRepository`；后端验证 token 后签发自己的会员 session。Firebase session 不能替代 后端签发的会员 session，也不能成为会员资料或权限的 source of truth。

登录页和注册页复用同一个 `MemberFederatedAuthActions`。provider 取消不显示错误；配置缺失、验证失败、待管理员审批必须呈现稳定状态。联合登录成功后与密码登录一样刷新 `memberSessionProvider` 并尽力同步当前设备 push token。

FlutterFire 客户端配置不存在时不显示联合登录入口，密码登录继续可用。公开认证写接口按操作类型限流：每个账号（规范化邮箱；验证码按其发送到的邮箱）一个较小的上限，同一客户端 IP 上所有人共用一个较高的上限，教会 Wi-Fi 下的会友不会互相挡住；联合登录只按 IP 限流；密码登录成功后清零该账号的登录计数；生产 API 只信任本机 nginx 代理提供的客户端地址。每次登录只新增一个会话，不影响该会员在其他设备上的会话；会话在登出、重设密码或 30 天到期时结束。后端每小时删除过期的会话和验证码（`MemberAuthCleanupScheduler`）。

会话在锁定会员行的事务内创建：会员仍为 active，且密码仍是本次登录校验过的那一个。密码在校验期间被重设时返回 `member_credentials_invalid`，旧密码不能在重设后留下会话。

后端以 `provider + providerSubject` 识别外部身份。首次登录只在 Firebase 已验证邮箱时按邮箱关联现有会员；`users.verified_email` 记录会员已证明归自己的邮箱（注册验证码、重设密码验证码或 Google/Apple）。现有会员的当前邮箱从未被证明时（关闭邮箱验证时的注册，或管理员填写、修改的邮箱），注册者未必是邮箱主人：关联在同一事务内清除密码、撤销全部会话并解除该会员的推送设备，之后用 Google/Apple 登录；同一会员同一 provider 出现不同 subject 时必须拒绝自动关联并交由管理员处理。新会员仍遵守开放注册和管理员审批设置，关闭注册不能阻止已经绑定的会员登录。

## Password Recovery

恢复请求始终返回同形 challenge。邮件只发给 active 且有 password credential 的会员；其他邮箱同样保存一个 challenge，但不发送也没有可匹配的验证码，因此重复请求、错误次数和限流的结果与会员邮箱相同。查询和创建在 repository 的单一临界区完成：60 秒（`resendAfterSeconds`）内的重复或并发请求返回同一 challenge，不再投递邮件；超过 60 秒，或 5 次机会用完后，新请求作废旧 challenge 并发送新验证码。每个邮箱每小时最多 5 个重设 challenge，即最多猜 25 次（约 1/36000 的机会），之后返回 `429 member_auth_rate_limit_exceeded` 和 `Retry-After`；仍可用的验证码则继续返回。

响应不等待邮件投递，也不报告投递失败，因此响应时间和邮件故障都不会透露邮箱是否属于会员（`MemberCodeMailer`）。投递失败时记录不含邮箱和验证码的日志，并把 challenge 标记为未投递；同一 challenge 的下一次请求立即发送新验证码。未投递的 challenge 仍计入每小时 5 个，否则故障期间会员邮箱与未知邮箱的结果会不同。后端关闭时最多等待 5 秒让投递完成，放弃的邮件会记录日志。

确认操作在同一 repository transaction 中校验/消费 code、更新 password hash、撤销该会员所有 session，并把该会员登记的推送设备改为访客设备。未知邮箱、过期 code 与错误 code 不泄漏账号存在性。

注册验证码使用同一上限：每个邮箱每小时最多 5 个，之后返回同样的 `429`。注册仍等待投递，失败时返回错误、删除该验证码且不计入次数；已注册的邮箱本来就返回 `member_registration_unavailable`。

## Account Deletion

会友可以自己注销账号：App 的个人资料页（`DELETE /v1/member/account`），或公开网站 `/delete-account`（邮箱 -> 验证码 -> 注销，不需要 App，也是提供给应用商店的网址）。网站的验证码与重设密码同一套规则（`MemberCodeChallenges`）：响应不透露邮箱是否属于会员，只发给 active 或 pending 的账号；停用或封锁的账号由教会处理，验证码发出后才被封锁的也不能注销。

- 删除：会员账号、资料、密码、外部身份、会话、验证码、推送设备、收件箱，以及会员写下或报名的内容。没有外键的表列在 `postgres_member_account_deletion.ts` 的 `memberRows`，其余随 `users` 行级联删除；新增存有会员 id 的表时，测试要求它进入该清单或保留清单。
- 保留：奉献记录和年度证明，用于账目和报税，仍挂在已删除的会员 id 下；按邮箱归属该会员的网站奉献同时写入该 id。审计只记录会员 id 和从哪里提出（`member.account.delete`）。
- 整个删除在一个事务内；失败时账号不变，App 里的会友仍保持登录。
- App 注销成功后删除本机该账号的经文心得、书签、阅读位置、讲道进度和待发送的读经打卡，推送与年度证明 PDF 随会话结束清除。注销请求没有收到答复时 App 自动再问一次，会话已失效即视为已注销。在网站注销时，其他设备上的本机数据在卸载 App 时删除。
- 备份里的旧数据保留到备份到期（[Database Backup](../database_backup.md)）；`mbcwalkwith restore` 恢复备份时按原库的审计记录重新注销。

尚未完成：Firebase 项目还不存在，注销时不撤销 Sign in with Apple 的 token，也不删除 Firebase 上的用户记录。Apple 要求提供 Sign in with Apple 的 App 在注销时撤销 token，所以开启 Apple 登录前必须补上。

## Push Devices

重设密码或关联未证明邮箱的账号后，该会员的设备只作为访客设备接收公开推送，不再接收会员推送；收件箱和通知偏好属于会员，不随设备转移。会员在设备上重新登录后，App 重新登记该设备。登出时 App 先撤销设备登记，再结束会话；会话只是到期（30 天）时后端不改动设备登记，设备继续收到会员推送，直到 App 下次运行、收到 `401` 并改以访客登记。

## Boundaries

- UI 不直连 API，也不保存 token 或 password。
- `MemberSessionRepository` 是 App token、session 和 member auth request 的唯一 owner。
- 注册是否开放、邮箱验证和管理员审核只由后端 settings 决定。
- Firebase Admin credential 是后端 capability 配置，不进入 App、数据库或 API response。
- `member_external_identities` 只保存外部身份映射；`users`、`member_profiles` 和 `member_sessions` 仍是业务身份事实来源。
- 首次创建或关联外部身份必须写脱敏审计，只记录会员、provider、创建/关联结果和是否清除了密码。审计行由 repository 在外部身份的同一事务内写入（首次登录新建的会员也在该事务内）；审计写入失败时身份和新会员一起回滚，请求返回可重试的 500，重试只关联并审计一次。
- 邮件是 capability，未能投递的验证码不能再使用：注册删除 challenge，重设密码把它标记为未投递。

## Verification

- 邮箱格式不正确时登录页只显示行内错误，不发送请求。
- 重设密码后返回登录页并填入邮箱，再返回回到原页面；没有下层页面的认证页返回到 Mine。
- 密码成功登录后安全保存 session 并尽力同步设备 token。
- 重设密码后旧 session 必须失效，新密码可登录；另一台设备登录不影响现有 session。
- 未知邮箱请求与有效邮箱请求返回相同公开形状。
- Google/Apple token 必须验证签名、撤销状态、provider 与 verified email。
- 首次联合登录、已有账号关联、关闭注册、待审批和身份冲突均有目标测试。
- 注销后账号的数据行已删除、奉献仍在；App 注销失败时保持登录并保留本机数据。
- 外部身份审计写入失败时不留下身份或新会员，重试只写一行审计（in-memory 路由测试与 Postgres 集成测试）。
