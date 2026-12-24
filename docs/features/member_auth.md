# Member Auth

状态：独立认证页面、密码恢复与 Firebase 联合登录闭环已接入

## Goal

让访客以清晰、可恢复且不泄漏账号状态的方式登录、注册和重设密码；认证不是 Mine 资料页的子功能。

## Owners

- App feature owner：`apps/mobile/lib/features/member_auth/`。
- Backend owner：`backend/src/modules/members/auth/`。
- Source of truth：后端用户、会员资料、password credential、session 与 challenge。

## App Flow

`/auth/login` 在同一页收集邮箱和密码：先在本地校验邮箱和密码不为空，再调用 repository 登录，不请求后端探测账号是否存在。注册、邮箱验证和密码恢复各自使用根级二级路由。Mine 与其他受保护入口只打开登录路由。

登录入口都是 push，返回即以访客身份回到原页面。重设密码成功后回到打开恢复页的登录页，填入重设的邮箱并清空密码；恢复页下面不是登录页时，由登录页替换恢复页，下面的页面保留。认证页面始终显示返回按钮：下面没有页面时（如由链接直接打开）返回到 Mine，请求进行中不离开。

认证页面使用统一的居中 MD3 壳层、filled 输入框和共享 `AppButton`。登录页提供密码可见性、忘记密码、提交 loading、行内错误状态、联合登录入口，以及开放注册时的注册切换；密码恢复和邮箱验证页以可点击账号行显示当前邮箱。认证路由使用短距离淡入位移动画，键盘出现时页面通过滚动与底部 inset 保持操作可达。

Google 与 Apple 登录由 Firebase Auth 完成客户端身份验证。App 只把短期 Firebase ID Token 交给 `MemberSessionRepository`；后端验证 token 后签发自己的会员 session。Firebase session 不能替代 MBCG session，也不能成为会员资料或权限的 source of truth。

登录页和注册页复用同一个 `MemberFederatedAuthActions`。provider 取消不显示错误；配置缺失、验证失败、待管理员审批必须呈现稳定状态。联合登录成功后与密码登录一样刷新 `memberSessionProvider` 并尽力同步当前设备 push token。

FlutterFire 客户端配置不存在时不显示联合登录入口，密码登录继续可用。公开认证写接口按操作类型限流：每个账号（规范化邮箱；验证码按其发送到的邮箱）一个较小的上限，同一客户端 IP 上所有人共用一个较高的上限，教会 Wi-Fi 下的会友不会互相挡住；联合登录只按 IP 限流；密码登录成功后清零该账号的登录计数；生产 API 只信任本机 nginx 代理提供的客户端地址。同一会员、IP 与 user agent 创建新会话时，后端原子撤销该客户端旧的有效会话，避免重复 token 交换持续堆积会话。

后端以 `provider + providerSubject` 识别外部身份。首次登录只在 Firebase 已验证邮箱时按邮箱关联现有会员；同一会员同一 provider 出现不同 subject 时必须拒绝自动关联并交由管理员处理。新会员仍遵守开放注册和管理员审批设置，关闭注册不能阻止已经绑定的会员登录。

## Password Recovery

恢复请求始终返回同形 challenge。只有 active 且有 password credential 的会员才会持久化 `password_reset` challenge；未知邮箱只得到不持久化的 dummy response。真实 reset challenge 的查询和创建必须在 repository 的单一临界区完成，同邮箱有效期内复用同一 challenge，重复或并发请求不会再次投递邮件。确认操作在同一 repository transaction 中校验/消费 code、更新 password hash、撤销该会员所有 session。未知邮箱、过期 code 与错误 code 不泄漏账号存在性。

## Boundaries

- UI 不直连 API，也不保存 token 或 password。
- `MemberSessionRepository` 是 App token、session 和 member auth request 的唯一 owner。
- 注册是否开放、邮箱验证和管理员审核只由后端 settings 决定。
- Firebase Admin credential 是后端 capability 配置，不进入 App、数据库或 API response。
- `member_external_identities` 只保存外部身份映射；`users`、`member_profiles` 和 `member_sessions` 仍是业务身份事实来源。
- 首次创建或关联外部身份必须写脱敏审计，只记录会员、provider 和创建/关联结果。审计行由 repository 在外部身份的同一事务内写入（首次登录新建的会员也在该事务内）；审计写入失败时身份和新会员一起回滚，请求返回可重试的 500，重试只关联并审计一次。
- 邮件是 capability，投递失败必须使对应 challenge 失效。

## Verification

- 邮箱格式不正确时登录页只显示行内错误，不发送请求。
- 重设密码后返回登录页并填入邮箱，再返回回到原页面；没有下层页面的认证页返回到 Mine。
- 密码成功登录后安全保存 session 并尽力同步设备 token。
- 重设密码后旧 session 必须失效，新密码可登录。
- 未知邮箱请求与有效邮箱请求返回相同公开形状。
- Google/Apple token 必须验证签名、撤销状态、provider 与 verified email。
- 首次联合登录、已有账号关联、关闭注册、待审批和身份冲突均有目标测试。
- 外部身份审计写入失败时不留下身份或新会员，重试只写一行审计（in-memory 路由测试与 Postgres 集成测试）。
