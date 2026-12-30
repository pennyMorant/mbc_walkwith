# VPS Deployment

Audience: operators installing and updating MBC WalkWith on their own server,
and developers changing how that works.

A version tag publishes a release (§5). One command installs it on a server,
another updates it. The server holds no source, build tools or repository
access, and an update that does not work switches back by itself. The optional
Docker path is separate ([docker_deployment.md](docker_deployment.md)); do not
run both on one server.

## 1. Install

Needed: Debian or Ubuntu with systemd, x64 or ARM64, root; a domain pointing at
the server; an R2 (S3-compatible) public bucket with its public address, a
second private bucket, and an access key for both.

```sh
curl -fsSL https://github.com/pennyMorant/mbc_walkwith/releases/latest/download/install.sh | sudo bash
```

It asks for the domain, an administrator email and the storage settings, then
runs without questions: nginx, PostgreSQL, a system user, a database with a
random password, the settings, the app, the certificate and the daily backup.
At the end it says where the first administrator's password is.

Without questions:

```sh
curl -fsSL <the same address> | sudo bash -s -- \
  --domain example.org --email ops@example.org --settings /root/settings
```

`--settings` names a file of `KEY=VALUE` lines for `backend.env`, such as the
`S3_*` values and `MEDIA_PUBLIC_BASE_URL`. More options: `--admin-domain`,
`--api-domain`, `--port` (the API's port, only inside the
server: 3020, or the next free one). An IP address works as
the domain, on http only.

Visitors come in through nginx on ports 80 and 443. Other nginx sites on the
server stay; when another program holds one of the two ports, the install names
it and stops before changing anything.

- Running it again keeps the settings, secrets and data, and asks only for what
  is missing.
- The storage is tried with a small file in both buckets, opened once from the
  public address and deleted. When that fails the reason is shown and the
  settings are asked again.
- Left a storage setting empty? Everything but the app is set up. Run
  `sudo mbcwalkwith storage`, then `sudo mbcwalkwith deploy`.
- No certificate yet (the domain does not point here)? The site runs on http;
  run `sudo mbcwalkwith ssl` later. Do not sign in over http on a real site.
- A port, a domain in another nginx site, or a database of another owner stops
  the install instead of being taken over.

## 2. Commands

| Command | What it does |
| --- | --- |
| `mbcwalkwith deploy` | Update to the newest version |
| `mbcwalkwith deploy --version <version>` | Switch to a version kept on the server |
| `mbcwalkwith status` | Version, services, addresses, certificate, backups |
| `mbcwalkwith restart` | Check `backend.env`, then restart with it |
| `mbcwalkwith logs [api\|nginx\|backup]` | The last log lines |
| `mbcwalkwith backup` | Back up now; `backup offsite` and `backup verify`: [database_backup.md](database_backup.md) |
| `mbcwalkwith ssl [--domain …] [--admin-domain …] [--api-domain …] [--email …] [--website-elsewhere yes\|no]` | Change the domains, request the certificate; a site with HTTPS stays as it was when they get none |
| `mbcwalkwith restore DUMP` | Run on a backup, see [Database Backup](database_backup.md) |
| `mbcwalkwith website FILE` | Put a build of the website (`website-VERSION.tar.gz`) at `/`; it is updated apart from the app, the last three stay, and an older file again goes back to it |
| `mbcwalkwith publish-app FILE` | Put an Android test version (`walkwith-1.0.0-2.apk`: version, build) in the public bucket and offer it on the site; the version before stays when anything is wrong |
| `mbcwalkwith storage` | Set the R2 storage, for example with a new key; it is tried first, and the present settings stay until the new ones work |
| `mbcwalkwith import-bible-knowledge` | Load the packaged people and places again, over staff changes |
| `mbcwalkwith uninstall [--delete-database]` | Back up, then remove the app; asks for typed confirmation |

All need root. `uninstall` keeps the backups and a copy of the settings in
`/var/backups/mbc_walkwith`, and the database unless told otherwise.

## 3. What an Update Does

1. Reads the newest version, downloads it and checks its SHA-256.
2. Continues with the new version's own scripts.
3. Runs the new program and has it check the whole configuration.
4. Backs up the database; no backup, no update.
5. Runs the new migrations, all in one transaction.
6. Points `current` at the new version and restarts the service.
7. Asks `/v1/health`, which includes the database, for up to a minute.
8. Healthy: updates the installed command, nginx and timers, and keeps the
   newest five versions. Not healthy, or interrupted: switches back to the
   previous version and deletes the new one.

Switching back never changes the database back, so **every migration must work
with the previous program version** (`agent-workflow/backend_workflow.md`).

## 4. On the Server

```text
/opt/mbc_walkwith/releases/<version>/   program, web/, migrations/, data/, server/
/opt/mbc_walkwith/current               link to the running version
/opt/mbc_walkwith/server/               the installed scripts
/etc/mbc_walkwith/backend.env           settings and secrets of the API
/etc/mbc_walkwith/deploy.env            domains, email, where to update from
/etc/mbc_walkwith/backup.env            backups
/var/backups/mbc_walkwith/              database backups
```

- `mbcwalkwith-api.service` runs the program as the user `mbcwalkwith`, which
  can write none of this, on 127.0.0.1 only. Backup timers are
  `mbcwalkwith-backup*.timer`.
- Every setting is listed in `backend/.env.production.example`. The files are
  read by systemd, not a shell: one `KEY=value` per line, nothing expanded. A
  value with backslashes, such as a JSON key, goes between single quotes. Only
  `backup.env` is read by a shell too: quote values with spaces or `<`.
- **The website on another host** (such as Cloudflare): first let its domain
  point there, then run `mbcwalkwith ssl --website-elsewhere yes`. The domain
  leaves nginx and the certificate here: with it, the whole certificate, also
  of the admin Web and the API, could not be renewed any more. The backend
  still knows the address (`PUBLIC_WEB_ORIGIN`), for what a browser there may
  read, the site map and shared links. The admin Web and the API need domains
  of their own.
- Every domain serves the site at `/`, the admin Web at `/admin/` and the API at
  `/v1/`; a separate admin domain opens `/admin/`, a separate API domain serves
  only `/v1/`. The Webs call `/v1` on their own domain, so one build fits all.
- nginx and the API log paths, never query strings: those can carry an email
  address or a search.
- The server does no sermon transcription; that runs on a local workstation.

## 5. Publishing

A push to `main` is only checked. A release is made by giving a commit of `main`
a version number:

```sh
git tag v1.2.0 && git push origin v1.2.0
```

`.github/workflows/release.yml` then runs the full verification,
the build (`tools/scripts/release/build_release.sh`), a complete install test on
an x64 and an ARM64 server, then a GitHub release with that number as its
title. Servers name the version by the commit's time (UTC) and id,
`20260101-1200-abc1234`, so a newer one sorts after an older one. Ten releases stay published. The
files are public and contain no secret.

A fork publishes under its own address. To install from another place that has
the same layout, set `MBC_WALKWITH_RELEASE_URL` for the installer; the server
remembers it in `deploy.env`.

The program is one executable (`backend/src/cli.ts`) with `version`,
`check-config`, `migrate`, `import-bible-knowledge`, `publish-app` and `serve`.

The scripts are in `tools/scripts/vps/`: `mbcwalkwith.sh` (the command), `lib/`
(one file per job), `backup.sh`, `nginx/` and `systemd/`. `install.sh` is made
from three of the `lib/` files. After changing them, run the install test on a
throwaway Ubuntu machine; it takes over nginx, PostgreSQL and `/opt`:

```sh
bun run build:release
sudo MBC_WALKWITH_DISPOSABLE_MACHINE=yes \
  bash tools/scripts/vps/tests/install_test.sh dist/release
```
