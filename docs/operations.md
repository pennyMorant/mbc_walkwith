# Operations Runbook

This runbook is the working order for local development, staging, and a small
production deployment of the API, admin web, sermon media, and local sermon
package workflow.

For VPS automation and release management, see
[vps_deployment.md](vps_deployment.md).

For the optional Docker/Compose path, see
[docker_deployment.md](docker_deployment.md). Docker support is additive; the
native Bun/systemd/PostgreSQL/Nginx deployment remains supported.

For PostgreSQL encrypted backup, retention, alerting, and recovery procedures,
see [database_backup.md](database_backup.md).

## Common Commands

Install dependencies:

```sh
bun install
```

Run local API and admin web in separate terminals:

```sh
bun run dev:api
bun run dev:web
```

Run migrations:

```sh
bun run db:migrate
```

Backend migrations are executed by Drizzle Kit using
`backend/drizzle.config.ts`, the schema folder `backend/src/shared/db/schema/`,
and `backend/migrations/`.

Import packaged Bible knowledge assets into Postgres:

```sh
DATABASE_URL=postgres://user@localhost:5432/mbc_walkwith \
bun run db:seed:bible-knowledge
```

Build the admin and public web bundles:

```sh
bun run build
```

Build a local linux-x64 prebuilt release for a small VPS:

```sh
VITE_API_BASE_URL=http://<server-ip>/v1 \
VITE_ADMIN_BASE_PATH=/admin/ \
bun run build:prebuilt
```

On macOS, ARM Linux, or another non-linux-x64 host, this command automatically
uses Docker with `--platform linux/amd64`. Docker must be running. The migration
runtime is therefore installed for the same platform used by the VPS; native
builds remain available on Linux x86_64.

The normal VPS artifact is built by
`.github/workflows/prebuilt_release.yml`. Configure repository variables
`DEPLOY_API_BASE_URL` and `DEPLOY_ADMIN_BASE_PATH`; every successful `main`
build updates the `deployment-latest` prerelease with a stable archive name and
SHA-256 checksum. Before it builds, the workflow runs the verification workflow
(`.github/workflows/verify.yml`, see [testing.md](testing.md) §4 CI):
`bun run check` with the Postgres integration tests, the complete Drizzle
migration chain twice on an empty PostgreSQL database, the Web tests, and the
Flutter App's analyzer and tests. A failure in any of them stops the release.

Start the production API with Bun running the TypeScript sources:

```sh
bun run start:api
```

When `NODE_ENV=production`, the API refuses to start unless `DATABASE_URL` is
set and `USE_MOCK_DATA=false`.

Each API process has one database connection pool with these limits. They are
integers in the given range; the API refuses to start on any other value.

| Variable | Default | Range | Limits |
| --- | ---: | --- | --- |
| `DB_POOL_MAX` | 10 | 1-200 | Connections per API process. Keep the sum over all processes below Postgres `max_connections`. |
| `DB_CONNECTION_TIMEOUT_MS` | 10000 | 100-60000 | Connecting, or waiting for a free connection. |
| `DB_STATEMENT_TIMEOUT_MS` | 30000 | 1000-600000 | One statement, with its wait for row and advisory locks. Postgres cancels it; if Postgres does not answer either, the API gives up 5 seconds later and discards the connection. |
| `DB_IDLE_IN_TRANSACTION_TIMEOUT_MS` | 30000 | 1000-600000 | A transaction with no running statement. Postgres ends its connection. |

A request that hits a limit fails with a retryable 500.
Migrations (`db:migrate`) and the import and smoke scripts connect without
these timeouts. When Postgres restarts or drops a connection, the API logs
`database connection lost` with the error code and message, fails only the
queries running on that connection, and connects again for the next query.

Each API process also retries failed deletions of stored media and sermon
audio. Keep it on in production: until the deletion succeeds, the public file
of a restricted photo stays reachable by its link.

| Variable | Default | Range | Meaning |
| --- | ---: | --- | --- |
| `OBJECT_CLEANUP_RETRY_SCHEDULER_ENABLED` | true | true, false | Off, only an administrator's retry deletes them. |
| `OBJECT_CLEANUP_RETRY_SCHEDULER_INTERVAL_MS` | 60000 | 1000-3600000 | Time between runs. |
| `OBJECT_CLEANUP_RETRY_SCHEDULER_BATCH_SIZE` | 20 | 1-500 | Most deletions per run, for media and for sermon audio each. |

The wait after a failure doubles from 1 minute to 6 hours and then stays there.
A run with failures logs `media cleanup retry scheduler could not delete
objects` (or `sermon audio ...`) with the counts.

When Admin Settings enables `member.requireEmailVerification`, configure Resend
with `MEMBER_EMAIL_PROVIDER=resend`, `RESEND_API_KEY`, and
`MEMBER_EMAIL_FROM`. Without it, registration returns a configuration error
instead of claiming that a verification email was sent.

Verify before deploy:

```sh
bun run check
```

## Local Development Modes

Initialize the ignored local configuration and run the complete Web stack:

```sh
bun run local:init
bun run local:check
bun run local:web
```

See [local_environment.md](local_environment.md) for individual API, Web, and
Flutter commands. The inline commands below remain useful for temporary
overrides and CI diagnostics.

Fast mock mode:

```sh
USE_MOCK_DATA=true bun run dev:api
bun run dev:web
```

Postgres mode:

```sh
createdb mbc_walkwith
DATABASE_URL=postgres://user@localhost:5432/mbc_walkwith \
USE_MOCK_DATA=false \
bun run db:migrate

DATABASE_URL=postgres://user@localhost:5432/mbc_walkwith \
USE_MOCK_DATA=false \
bun run dev:api
```

Admin web talks to `http://localhost:3020/v1` by default. Set
`VITE_API_BASE_URL` when using another API origin.

## Production Order

Source deploy order:

1. Install dependencies with `bun install`.
2. Set backend env from `backend/.env.example`.
   Production deploys should use `backend/.env.production.example` as the
   stronger starting point.
3. Run `bun run build` to produce the admin and public web bundles.
4. Run `bun run db:migrate`.
5. Run `bun run db:seed:bible-knowledge` to publish packaged reader-assist people and places into Postgres.
6. Start API with `bun run start:api`.
7. Serve `apps/admin_web/dist` and `apps/public_web/dist` behind HTTPS.
8. Check `/v1/health`. The API does not start in production without Postgres and the R2/S3 settings.

Small VPS prebuilt order:

1. Push the reviewed commit to `main` or run the GitHub workflow manually.
2. GitHub Actions runs the full verification (backend, Web and Flutter App),
   then builds the complete linux-x64 release.
3. Run `mbcwalkwith deploy-release` on the VPS.
4. The VPS downloads only the archive and checksum, validates the release
   manifest, runs Drizzle Kit migrations, switches
   `current`, restarts `mbcwalkwith-api`, and checks `/v1/health`.

For a one-IP test server, the expected HTTP layout is:

```text
/          public landing web
/admin/    admin web
/v1/       backend API
```

The prebuilt path does not run `bun install` or frontend/backend build on the
VPS. The GitHub-built archive includes a minimal Drizzle Kit migration runtime
under `backend/node_modules`, and the server uses the Bun runtime to execute
`backend_dist/main.js`.

The VPS does not run sermon transcription, outline generation, or Scripture
extraction. Sermon media processing runs on a local workstation and the
reviewed package is uploaded through `/v1/admin/sermons/:sermonId/local-package`.

Optional Docker order:

1. Run `bun run check` on the source checkout.
2. Build the API, migration, and Web images locally for `linux/amd64`.
3. Push them to a registry or export/load them on the VPS.
4. Configure Docker-specific `compose.env` and `backend.env` outside Git.
5. Run `tools/scripts/docker/manage.sh deploy`.

The Docker manager starts PostgreSQL, runs the same Drizzle Kit migrations as a
one-shot container, then starts API and Web. It does not modify the native
systemd units, host PostgreSQL, or host Nginx configuration.

## Rate Limit Env

All limits are fixed windows stored in the Postgres `rate_limit_buckets` table,
so they hold across API restarts, multiple processes, and multiple hosts that
share one database. Each limited request costs one small upsert. Mock-data mode
(`USE_MOCK_DATA=true`) has no database and keeps counters in process memory.
Limits use the client IP that Fastify resolves through `TRUST_PROXY`; without
the proxy allowlist every request behind Nginx shares one IP and one bucket.

```sh
MEMBER_AUTH_RATE_LIMIT_WINDOW_MS=60000
MEMBER_AUTH_RATE_LIMIT_PER_WINDOW=10
MEMBER_AUTH_RATE_LIMIT_PER_IP=60
ADMIN_AUTH_RATE_LIMIT_WINDOW_MS=900000
ADMIN_AUTH_RATE_LIMIT_PER_IP=20
ADMIN_AUTH_REFRESH_RATE_LIMIT_PER_IP=120
ADMIN_AUTH_RATE_LIMIT_PER_ACCOUNT=10
ANONYMOUS_WRITE_RATE_LIMIT_WINDOW_MS=60000
ANONYMOUS_WRITE_RATE_LIMIT_PER_WINDOW=20
ANONYMOUS_WRITE_RATE_LIMIT_PER_IP=120
```

- Member registration, sign-in, verification codes and password resets are
  limited per normalized email (`MEMBER_AUTH_RATE_LIMIT_PER_WINDOW`) and, for
  everyone on one IP together, at the higher `MEMBER_AUTH_RATE_LIMIT_PER_IP`,
  so one church Wi-Fi does not lock members out. Each action counts
  separately. A code counts for the email it was sent to, and a successful
  password sign-in clears that email's sign-in counter. On top of this an
  email gets at most five registration codes and five password reset codes an
  hour. Google and Apple sign-in is limited per IP only.
- Password reset requests answer before the email is sent, so a mail outage
  shows only in the log: `password reset email not sent`, or at shutdown
  `password reset emails still being sent at shutdown may be lost`. Neither
  holds the address or the code.
- Admin login is limited per IP and per normalized email. A successful login
  clears that email's counter.
- Admin refresh has its own per-IP ceiling. Each open Admin Web tab refreshes
  about once per 15-minute access-token lifetime, so staff sharing one office
  IP need more room than login. Admin Web keeps the session when refresh is
  rate limited and signs out only when the refresh session is rejected.
- Anonymous App writes (sermon progress, reading plans, verse notes, discussion
  responses, newcomer forms, prayer requests) are limited per `x-external-user-id`
  installation. Requests without one are limited per IP at the same value.
  Identified installations behind one IP, such as church Wi-Fi on Sunday, share
  the higher `ANONYMOUS_WRITE_RATE_LIMIT_PER_IP` ceiling. The App reports sermon
  progress about every 15 seconds, so the default allows roughly 30 concurrent
  anonymous listeners per IP.
- Signed-in member requests are not limited by the anonymous write limiter.
- AI requests use `AI_RATE_LIMIT_WINDOW_MS`, `AI_ADMIN_RATE_LIMIT_PER_WINDOW`,
  and `AI_MEMBER_RATE_LIMIT_PER_WINDOW` on the same shared store.
- Set a limit or window to `0` to disable that limiter.
- If Postgres is unavailable, limited endpoints fail with a server error rather
  than silently skipping the limit.

## Media Storage Env

Local file storage is supported only for development and automated tests:

```sh
MEDIA_STORAGE_DRIVER=local
MEDIA_UPLOAD_DIR=/var/lib/mbc_walkwith/uploads
```

Local development may use a repository-relative `uploads` path. Production
startup rejects this driver.

Cloudflare R2 or other S3-compatible storage:

```sh
MEDIA_STORAGE_DRIVER=s3
S3_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com
S3_REGION=auto
S3_BUCKET=<bucket>
S3_PRIVATE_BUCKET=<private-bucket>
S3_ACCESS_KEY_ID=<key>
S3_SECRET_ACCESS_KEY=<secret>
S3_FORCE_PATH_STYLE=true
MEDIA_PUBLIC_BASE_URL=https://media.example.com
```

`MEDIA_PUBLIC_BASE_URL` should be the Cloudflare custom domain attached only to
`S3_BUCKET`. `S3_PRIVATE_BUCKET` must be a different bucket with no public
domain or public development URL. Public images are delivered directly from R2;
private objects remain accessible only through signed backend flows.

Local sermon processing configuration belongs to the local workstation, not the
backend VPS. See [local_sermon_processing.md](local_sermon_processing.md) and
`apps/sermon_studio/README.md`.

## Smoke Test

The Postgres smoke path covers migrations, login, sermon creation, audio upload,
reviewed local package import, publish, public API read, and cleanup:

```sh
DATABASE_URL=postgres://user@localhost:5432/mbc_walkwith_smoke \
USE_MOCK_DATA=false \
bun run db:smoke
```

By default the smoke path uses local media storage and a reviewed local package.
To exercise R2/S3 storage, set the S3 env values before running `db:smoke`:

```sh
DATABASE_URL=postgres://user@localhost:5432/mbc_walkwith_smoke \
USE_MOCK_DATA=false \
MEDIA_STORAGE_DRIVER=s3 \
S3_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com \
S3_REGION=auto \
S3_BUCKET=<bucket> \
S3_ACCESS_KEY_ID=<key> \
S3_SECRET_ACCESS_KEY=<secret> \
bun run db:smoke
```
