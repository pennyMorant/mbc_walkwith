# Auth SDK

Member sign-in, registration and sessions are in the App SDK
([account](../../packages/app_sdk/reference/account.md)) and the
[Member Auth](../features/member_auth.md) feature.

## Admin Auth

Primary files:

- `apps/admin_web/src/core/api/client.ts`
- `apps/admin_web/src/core/auth/auth_storage.ts`
- Admin auth API helpers under `apps/admin_web/src/core/api/`

Rules:

- Admin pages use `core/api` helpers.
- Token refresh belongs in `ApiClient`.
- Permissions should be read from admin auth state, not hard-coded in pages.
