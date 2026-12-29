# MBC WalkWith

The backend and admin console of MBC WalkWith, a church life
companion App.

The source code is released under the Apache License 2.0. Church deployment
data, credentials, private member information, and MBCG trademarks are not part
of that license. Read [Open Source and Self-Hosting](docs/open_source_release.md)
before publishing a fork or deploying the system.

## Repository Layout

```text
apps/
  admin_web/    Admin web console
  sermon_studio/ Local Python sermon processing tool
  user_web/     Future member-facing web app

backend/        API and migrations
packages/       Shared contracts, the App SDK, types, and UI tokens
docs/           Architecture, core contracts, feature chains, domains, surfaces, capabilities, and development documents
infra/          Optional Docker and deployment infrastructure
tools/          Repository build, deployment, and maintenance scripts
```

## Website

A church's public website is its own design and lives in its own repository. It
reads the [public API](docs/surfaces/public_web.md) and is put on the server with
`mbcwalkwith website`; without one, `/` leads to the admin console.

## App

The iOS and Android App lives in its own private repository. It reaches this
backend only through the requests of the [App SDK](packages/app_sdk/README.md).
A change of a request goes into the backend first; the App follows it.

## Documentation

Start with:

- [docs/product_vision.md](docs/product_vision.md)
- [docs/architecture.md](docs/architecture.md)
- [docs/architecture/backend_web.md](docs/architecture/backend_web.md)
- [docs/core/README.md](docs/core/README.md)
- [docs/features/README.md](docs/features/README.md)
- [docs/stage_two_status.md](docs/stage_two_status.md)
- [docs/domains/README.md](docs/domains/README.md)
- [docs/surfaces/README.md](docs/surfaces/README.md)
- [docs/capabilities/README.md](docs/capabilities/README.md)
- [docs/api.md](docs/api.md)
- [docs/api_standards.md](docs/api_standards.md)
- [docs/closure_validation_plan_zh.md](docs/closure_validation_plan_zh.md)
- [docs/backend_release_checklist.md](docs/backend_release_checklist.md)
- [docs/local_sermon_processing.md](docs/local_sermon_processing.md)
- [docs/operations.md](docs/operations.md)
- [docs/local_environment.md](docs/local_environment.md)
- [docs/vps_deployment.md](docs/vps_deployment.md)
- [docs/docker_deployment.md](docs/docker_deployment.md)
- [docs/development_guidelines.md](docs/development_guidelines.md)
- [docs/push_notifications.md](docs/push_notifications.md)

Initialize and validate private local configuration with:

```sh
bun run local:init
bun run local:check
```

See [Local Private Environment](docs/local_environment.md) for the unified API
and Web startup commands.

In development the backend accepts the App's debug member token
(`DEBUG_MEMBER_AUTH_BYPASS`); `NODE_ENV=production` never does, and `false`
refuses it anywhere.

## Public Repository Safety

Before publishing or pushing a release branch, run:

```sh
bun run check:public-release
```

This checks tracked files for private runtime artifacts, high-confidence secret
formats, fixed private endpoints, and required open-source governance files.
The repository must contain only source code, documented public-domain or
licensed assets, examples, and synthetic test data. Production content remains
in Postgres/object storage and secrets remain in server-side environment files.

See [SECURITY.md](SECURITY.md), [CONTRIBUTING.md](CONTRIBUTING.md),
[TRADEMARKS.md](TRADEMARKS.md), and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Backend Smoke

Run migrations and the Postgres sermon smoke path:

```sh
DATABASE_URL=postgres://user@localhost:5432/mbc_walkwith_smoke \
USE_MOCK_DATA=false \
bun run db:smoke
```

The smoke script runs migrations, logs in as the dev admin, creates a sermon,
uploads audio, imports a reviewed local sermon package, publishes the sermon,
checks the public API, then removes the smoke data and uploaded audio.

Seed packaged Bible knowledge into Postgres for the backend CMS:

```sh
DATABASE_URL=postgres://user@localhost:5432/mbc_walkwith \
bun run db:seed:bible-knowledge
```

## Backend and Admin

Run API and admin web in separate terminals:

```sh
bun run dev:api
bun run dev:web
```

Sermon audio extraction and transcription run locally through
`apps/sermon_studio`. Church staff review the result and send it from there, through
the same admin API and permissions as Admin Web, or upload the files by hand.

Production build/start commands are documented in
[docs/operations.md](docs/operations.md).

GitHub Actions tests every push, and builds and publishes a release when a
version tag such as `v1.2.0` is pushed. A Debian or Ubuntu server (x64 or ARM64) installs it with one command and updates with
another; it needs no source, Bun or build tools:

```sh
curl -fsSL https://github.com/pennyMorant/mbc_walkwith/releases/latest/download/install.sh | sudo bash
sudo mbcwalkwith deploy
```

nginx serves the public site at `/`, the admin Web at `/admin/`, and the API at
`/v1/`. See [VPS Deployment](docs/vps_deployment.md).

Docker is also supported as an optional, parallel deployment adapter. It does
not replace the native VPS/systemd path. See
[docs/docker_deployment.md](docs/docker_deployment.md) for local `linux/amd64`
image builds, offline VPS transfer, Compose deployment, and container database
backup boundaries.
