# Capability Matrix

状态：当前外部能力和副作用边界矩阵

本文档把 capability 文档、真实 owner 文件、provider 配置和实现状态放在一张表里。
它不替代各 capability 细节文档，只用于防止外部副作用边界漂移。

## Matrix

App 端能力（系统朗读、音频播放、通知权限）的文档在 App 仓库。

| Capability | Status | Owner files | Provider/config boundary |
| --- | --- | --- | --- |
| [AI provider](ai_provider.md) | Implemented, provider-configured | `backend/src/modules/ai/ai-provider.factory.ts`, `backend/src/modules/ai/openai-compatible-ai.provider.ts`, `backend/src/modules/ai/gemini-ai.provider.ts`, `backend/src/modules/ai/disabled-ai.provider.ts` | `AI_PROVIDER`, `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL`, `AI_TIMEOUT_MS`, `AI_EXTRA_HEADERS_JSON` |
| [Payment gateway](payment_gateway.md) | Implemented for Stripe Checkout/webhook | `backend/src/modules/giving/stripe-giving.provider.ts`, `backend/src/modules/giving/stripe_giving_webhook_handler.ts`, `backend/src/modules/giving/giving.service.ts` | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_API_BASE_URL`, checkout success/cancel URLs |
| [Object storage](object_storage.md) | Unified media catalog implemented; production requires Cloudflare R2 | `backend/src/modules/media/media.service.ts`, `backend/src/modules/media/media-storage.service.ts`, `backend/src/modules/sermons/sermon-audio-storage.service.ts`, `backend/src/shared/object_cleanup/object_cleanup_retry_scheduler.ts`, `backend/src/config/env.ts` | `MEDIA_STORAGE_DRIVER`, `MEDIA_UPLOAD_DIR`, `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_PRIVATE_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_FORCE_PATH_STYLE`, `MEDIA_PUBLIC_BASE_URL`, `OBJECT_CLEANUP_RETRY_SCHEDULER_*` |
| [Notification delivery](notification_delivery.md) | Implemented with FCM/noop providers and retry/cancel | `backend/src/modules/notifications/notification.service.ts`, `backend/src/modules/notifications/fcm-push.provider.ts`, `backend/src/modules/notifications/noop-push.provider.ts`, `backend/src/modules/notifications/notification_retry_scheduler.ts` | `FCM_SERVICE_ACCOUNT_JSON`, `FCM_HTTP_TIMEOUT_MS`, retry scheduler env |
| [Email delivery](email_delivery.md) | Implemented for member verification with Cloudflare Email Sending or Resend; production rejects verification when unconfigured | `backend/src/modules/members/auth/member-email-verification.provider.ts`, `backend/src/modules/members/auth/member-auth.service.ts`, `backend/src/modules/members/auth/member_password_reset.service.ts` | `MEMBER_EMAIL_PROVIDER=cloudflare` with `CLOUDFLARE_EMAIL_ACCOUNT_ID` and `CLOUDFLARE_EMAIL_API_TOKEN`, or `resend` with `RESEND_API_KEY`; `MEMBER_EMAIL_FROM`, optional reply-to/timeout env |
| [Firebase identity](firebase_identity.md) | Implemented for Google/Apple member sign-in; provider project setup required | `backend/src/modules/members/auth/firebase-identity.verifier.ts`, member auth repositories | FlutterFire client options, optional `GOOGLE_SERVER_CLIENT_ID`, `FIREBASE_SERVICE_ACCOUNT_JSON` or shared `FCM_SERVICE_ACCOUNT_JSON` |
| [Scheduled notification](scheduled_notification.md) | Implemented as process-local notification retry scheduler; future reminder scheduling still planned | `backend/src/modules/notifications/notification_retry_scheduler.ts`, `backend/src/modules/notifications/notification.service.ts` | `NOTIFICATION_RETRY_SCHEDULER_ENABLED`, `NOTIFICATION_RETRY_SCHEDULER_INTERVAL_MS`, `NOTIFICATION_RETRY_SCHEDULER_BATCH_SIZE` |
| [PDF generation](pdf_generation.md) | Implemented for annual statement export | `backend/src/modules/giving/annual-statement-export.ts` | Backend generates PDF payload; App writes temporary PDF and invokes system share/open |
| [Media processing](media_processing.md) | Implemented as local audio extraction and transcription tooling, not a VPS worker; the workstation can send the result through the admin API | `apps/sermon_studio/sermon_studio/pipeline.py`, `apps/sermon_studio/sermon_studio/audio.py`, `apps/sermon_studio/sermon_studio/transcriber.py`, `apps/sermon_studio/sermon_studio/media_range.py` | Local machine config in `apps/sermon_studio/config.example.yaml`; `church.api_base_url` for sending; without it staff upload reviewed audio/text through Admin Web |
| [Data export](data_export.md) | Implemented for event registrations, giving CSV/PDF exports, and audit/list data | `backend/src/modules/life/event_registration_csv.ts`, `backend/src/modules/giving/annual-statement-export.ts`, `backend/src/modules/admin/giving/admin-giving.routes.ts`, `backend/src/modules/admin/life-posts/admin_life_post_registrations.routes.ts` | Export authorization belongs to admin routes/services; sensitive exports require audit |
| [QR check-in](qr_check_in.md) | Implemented for onsite event QR/short-code check-in | `backend/src/modules/life/life-post.service.ts`, `backend/src/modules/life/life.routes.ts`, `backend/src/modules/admin/life-posts/admin_life_post_registrations.routes.ts` | QR code validates the onsite check-in intent; source of truth remains `event_registrations` |

## Rules

- Capability docs must name real owner files when implementation exists.
- Planned capabilities must say they are planned and must not be documented as
  active provider behavior.
- Provider secrets must be listed only as environment/config keys, never as
  values.
- Feature docs may reference capabilities, but final business state stays with
  feature services and repositories.
