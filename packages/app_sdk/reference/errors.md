# 错误码

由 `bun run generate` 生成，不要手改。处理办法先看 [SDK 指南](../README.md#出错时)。

| 错误码 | 状态 | 意思 | 客户端怎么做 |
| --- | --- | --- | --- |
| `member_auth_required` | 401 | 没有带登录凭证 | 请用户登录 |
| `member_session_invalid` | 401 | 登录已过期或已失效 | 清除本机登录，请用户重新登录 |
| `member_account_inactive` | 401 | 账号已停用 | 清除本机登录，请用户重新登录 |
| `member_not_found` | 404 | 会员资料已不存在 | 清除本机登录，请用户重新登录 |
| `member_credentials_invalid` | 401 | 邮箱或密码不正确 | 说明原因，不要自动重试 |
| `member_pending_approval` | 403 | 密码正确，但教会还没审核通过 | 说明原因，不要自动重试 |
| `member_login_code_invalid` | 401 | 验证码不正确、已过期或已用过 | 让用户重新输入，或重新获取 |
| `member_registration_closed` | 403 | 现在不开放注册 | 说明原因，不要自动重试 |
| `member_registration_unavailable` | 409 | 这个邮箱不能注册，可能已有账号 | 提示直接登录 |
| `member_email_verification_unavailable` | 503 | 教会还没设置发送邮件 | 说明原因，不要自动重试 |
| `member_auth_rate_limit_exceeded` | 429 | 尝试次数太多 | 按 `retry-after` 秒数之后再试 |
| `member_firebase_auth_unavailable` | 503 | 没有开通 Google 或 Apple 登录 | 改用邮箱和密码 |
| `member_firebase_provider_unavailable` | 503 | Google 或 Apple 登录暂时不可用 | 稍后再试 |
| `member_firebase_token_invalid` | 401 | Google 或 Apple 凭证没有通过验证 | 重新走一次登录 |
| `member_firebase_identity_conflict` | 409 | 这个 Google 或 Apple 账号不能自动关联 | 说明原因，不要自动重试 |
| `feature_disabled` | 409 | 教会关闭了这项功能 | 重新读取公开设置，收起入口 |
| `idempotency_conflict` | 409 | 同一个提交编号已经用在别的内容上，第一次的已经收到 | 告诉用户已经收到；要再提交就换新编号 |
| `anonymous_write_rate_limit_exceeded` | 429 | 访客提交太频繁 | 按 `retry-after` 秒数之后再试 |
| `life_post_not_found` | 404 | 内容不存在或已下架 | 重新读取这项内容，再让用户决定 |
| `event_not_found` | 404 | 活动不存在 | 重新读取这项内容，再让用户决定 |
| `event_not_open` | 409 | 报名已截止或活动不接受报名 | 重新读取这项内容，再让用户决定 |
| `event_capacity_full` | 409 | 名额已满 | 重新读取这项内容，再让用户决定 |
| `event_party_size_invalid` | 400 | 人数超过上限 | 让用户修改人数 |
| `registration_already_exists` | 409 | 已经报名过 | 重新读取这项内容，再让用户决定 |
| `registration_not_found` | 404 | 没有报名记录 | 重新读取这项内容，再让用户决定 |
| `check_in_not_allowed` | 409 | 现在不能签到，或签到后不能再改 | 重新读取这项内容，再让用户决定 |
| `event_check_in_code_invalid` | 400 | 不是有效的签到二维码 | 请用户重新扫描 |
| `event_check_in_code_expired` | 409 | 签到二维码已过期 | 请用户找同工 |
| `event_check_in_code_disabled` | 409 | 签到二维码已停用 | 请用户找同工 |
| `group_not_found` | 404 | 小组不存在 | 重新读取这项内容，再让用户决定 |
| `group_not_open` | 409 | 小组现在不接受申请 | 重新读取这项内容，再让用户决定 |
| `group_capacity_full` | 409 | 小组已满 | 重新读取这项内容，再让用户决定 |
| `group_application_duplicate` | 409 | 已经申请过 | 重新读取这项内容，再让用户决定 |
| `group_application_not_found` | 404 | 没有这个申请 | 重新读取这项内容，再让用户决定 |
| `group_application_transition_invalid` | 409 | 申请已经处理过 | 重新读取这项内容，再让用户决定 |
| `group_membership_not_found` | 404 | 不是这个小组的成员 | 重新读取这项内容，再让用户决定 |
| `course_not_found` | 404 | 课程不存在 | 重新读取这项内容，再让用户决定 |
| `course_enrollment_closed` | 409 | 课程不接受报名 | 重新读取这项内容，再让用户决定 |
| `course_capacity_exceeded` | 409 | 课程名额已满 | 重新读取这项内容，再让用户决定 |
| `serving_assignment_not_found` | 404 | 服事安排不存在 | 重新读取这项内容，再让用户决定 |
| `serving_assignment_conflict` | 409 | 服事安排刚有变动 | 重新读取这项内容，再让用户决定 |
| `serving_permission_denied` | 403 | 不是自己的服事安排 | 重新读取这项内容，再让用户决定 |
| `serving_check_in_invalid` | 409 | 现在不能为这次服事签到 | 重新读取这项内容，再让用户决定 |
| `serving_availability_conflict` | 409 | 时间和已登记的重叠 | 让用户修改时间 |
| `serving_time_range_invalid` | 409 | 结束时间早于开始时间 | 让用户修改时间 |
| `care_request_not_found` | 404 | 关怀请求不存在 | 重新读取这项内容，再让用户决定 |
| `care_privacy_denied` | 403 | 不能查看这个关怀请求 | 说明原因，不要自动重试 |
| `newcomer_external_identity_conflict` | 400 | 请求头和内容里的访客编号不同 | 只用一个编号 |
| `sermon_not_found` | 404 | 讲道不存在或已下架 | 重新读取这项内容，再让用户决定 |
| `media_missing` | 404 | 没有音频 | 隐藏播放器 |
| `sermon_progress_identity_required` | 400 | 没有登录，也没有访客编号 | 带上 `x-external-user-id` |
| `sermon_discussion_guide_not_found` | 404 | 没有讨论问题 | 不显示这一块 |
| `sermon_discussion_response_invalid` | 409 | 回应和问题对不上 | 重新读取这项内容，再让用户决定 |
| `sermon_discussion_visibility_denied` | 403 | 访客不能公开回应 | 改成只有自己可见 |
| `sermon_discussion_user_required` | 400 | 没有登录，也没有访客编号 | 带上 `x-external-user-id` |
| `bible_verse_note_author_required` | 401 | 没有登录，也没有访客编号 | 带上 `x-external-user-id` |
| `bible_verse_note_not_found` | 404 | 心得不存在 | 重新读取这项内容，再让用户决定 |
| `bible_verse_note_permission_denied` | 403 | 只能改自己的心得 | 重新读取这项内容，再让用户决定 |
| `bible_verse_note_verse_invalid` | 400 | 经文编号和章节不一致 | 修正请求 |
| `reading_plan_not_found` | 404 | 读经计划不存在 | 重新读取这项内容，再让用户决定 |
| `reading_plan_day_not_found` | 404 | 计划里没有这一天 | 重新读取这项内容，再让用户决定 |
| `reading_plan_assignment_not_found` | 404 | 没有加入这个计划 | 重新读取这项内容，再让用户决定 |
| `reading_plan_assignment_closed` | 409 | 计划不接受加入 | 重新读取这项内容，再让用户决定 |
| `reading_plan_assignment_transition_invalid` | 409 | 计划状态刚有变动 | 重新读取这项内容，再让用户决定 |
| `reading_plan_progress_closed` | 409 | 计划现在不能打卡 | 重新读取这项内容，再让用户决定 |
| `reading_plan_permission_denied` | 403 | 只给会友的计划 | 请用户登录 |
| `reading_plan_user_required` | 400 | 没有登录，也没有访客编号 | 带上 `x-external-user-id` |
| `ai_provider_disabled` | 503 | 教会没有开通 AI | 收起入口 |
| `ai_provider_misconfigured` | 503 | AI 设置不完整 | 说明原因，不要自动重试 |
| `ai_rate_limited` | 429 | AI 用得太频繁 | 稍后再试 |
| `ai_token_quota_exceeded` | 429 | AI 本月用量已满 | 说明原因，不要自动重试 |
| `ai_provider_request_failed` | 502 | AI 服务没有完成回答 | 请用户稍后再试 |
| `ai_provider_response_invalid` | 502 | AI 服务的回答不能用 | 请用户稍后再试 |
| `ai_provider_network_failed` | 502 | 连不上 AI 服务 | 请用户稍后再试 |
| `ai_provider_timeout` | 504 | AI 服务太久没有回答 | 请用户稍后再试 |
| `statement_not_ready` | 404 | 年度证明还没准备好 | 说明原因，不要自动重试 |
| `statement_no_confirmed_gifts` | 409 | 这一年没有已确认的奉献 | 说明原因，不要自动重试 |
| `statement_stale` | 409 | 生成后奉献记录有变动 | 重新读取这项内容，再让用户决定 |
| `statement_currency_mismatch` | 409 | 这一年的奉献有不同货币 | 说明原因，不要自动重试 |
| `giving_fund_inactive` | 409 | 这个用途已停用 | 让用户换一个用途 |
| `giving_receipt_not_found` | 404 | 找不到这笔付款 | 说明原因，不要自动重试 |
| `checkout_session_failed` | 503 | 教会没有开通网上奉献 | 收起入口 |
| `checkout_session_failed` | 502 | 付款服务没有建立付款页 | 请用户稍后再试 |
| `checkout_session_failed` | 500 | 没有建立付款页，也没有扣款 | 请用户稍后再试 |
| `directory_entry_not_found` | 404 | 这个人已不公开，或自己还没关联 | 重新读取这项内容，再让用户决定 |
| `directory_view_limit_exceeded` | 429 | 一小时内打开太多家 | 按 `retry-after` 秒数之后再试 |
| `notification_item_not_found` | 404 | 通知已不存在 | 重新读取这项内容，再让用户决定 |
| `media_asset_not_found` | 404 | 图片不存在或不再公开 | 显示替代图 |
| `object_read_failed` | 503 | 录音或图片暂时读不出来 | 请用户稍后再试 |

下面这些不是某项功能给出的，显示页面自己的通用提示：

`validation_failed`、`route_not_found`、`bad_request`、`auth_required`、`forbidden`、`not_found`、`request_failed`、`internal_error`
