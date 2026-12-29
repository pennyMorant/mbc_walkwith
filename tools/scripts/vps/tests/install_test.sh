#!/usr/bin/env bash
# Installs a built release on this machine, updates it, breaks it, goes back,
# backs up and uninstalls. It takes over nginx, PostgreSQL and /opt, so it
# runs only on a machine made for it: the release workflow's, or a throwaway
# virtual one.
#   sudo MBC_WALKWITH_DISPOSABLE_MACHINE=yes install_test.sh dist/release
# shellcheck disable=SC2016 # the broken programs are written, not run, here
set -Eeuo pipefail

[[ "${MBC_WALKWITH_DISPOSABLE_MACHINE:-}" == "yes" && "$(id -u)" -eq 0 ]] || {
  echo "Only as root on a disposable machine; see the top of this file." >&2
  exit 2
}
release="$(cd "$1" && pwd)"
export MBC_WALKWITH_RELEASE_URL="file://${release}"
first="$(cat "${release}/latest/download/latest")"
name="mbc_walkwith"
domain="church.example.org"
backend_env="/etc/mbc_walkwith/backend.env"
platform="linux-x64"
[[ "$(uname -m)" == "x86_64" ]] || platform="linux-arm64"
work="$(mktemp -d)"
chmod 0755 "$work"

# On GitHub the reason also shows beside the run, without opening its log.
problem() {
  echo "FAILED: $*" >&2
  [[ -z "${GITHUB_ACTIONS:-}" ]] \
    || echo "::error::$* | last output: $(tail -n 8 "${work}/output" 2> /dev/null | tr '\n' ' ')"
}
trap 'problem "${current_step}, line ${LINENO}"; journalctl -u mbcwalkwith-api -n 40 --no-pager >&2 || true' ERR

current_step="Preparing"
step() { current_step="$*"; printf '\n########## %s\n' "$*"; }
fail() { problem "${current_step}: $*"; exit 1; }
expect() { [[ "$2" == "$3" ]] || fail "$1: expected '$3', got '$2'"; }
running() { basename "$(readlink -f /opt/mbc_walkwith/current)"; }
status_of() { curl -sk -o /dev/null -w '%{http_code}' --resolve "*:80:127.0.0.1" --resolve "*:443:127.0.0.1" "$1"; }
body_of() { curl -sk --resolve "*:80:127.0.0.1" --resolve "*:443:127.0.0.1" "$1"; }
# until_running VERSION: an update in the background gets that far, or fails.
until_running() {
  local attempt
  for ((attempt = 0; attempt < 600; attempt += 1)); do
    [[ "$(running)" != "$1" ]] || return 0
    sleep 0.2
  done
  fail "the update to $1 did not start it"
}
setting() { sed -n "s/^$1=//p" "$backend_env"; }
database() { runuser -u postgres -- psql -X -tAc "$1" "$name"; }
refused() { if "$@" > "${work}/output" 2>&1; then cat "${work}/output"; fail "accepted: $*"; fi; }

# publish VERSION COMMAND: a newer release whose program does COMMAND itself
# (as a shell line) and leaves everything else to the real one.
publish() {
  local version="$1" broken="$2" files="${work}/files" archive
  rm -rf "$files" && mkdir -p "$files" "${release}/download/${version}"
  tar -xzf "${release}/download/${first}/${name}-${first}-${platform}.tar.gz" -C "$files"
  echo "$version" > "${files}/VERSION"
  mv "${files}/${name}" "${files}/program"
  cat > "${files}/${name}" <<SCRIPT
#!/bin/sh
case "\$1" in version) echo ${version}; exit ;; esac
${broken}
exec "\$(dirname "\$0")/program" "\$@"
SCRIPT
  chmod 0755 "${files}/${name}"
  archive="${name}-${version}-${platform}.tar.gz"
  tar -czf "${release}/download/${version}/${archive}" -C "$files" .
  (cd "${release}/download/${version}" && sha256sum "$archive" > "${archive}.sha256")
  echo "$version" > "${release}/latest/download/latest"
}

# Some of GitHub's machines come with a program of their own on this port, and
# need it. Nothing here is wrong then; the next machine is another one.
if [[ -n "$(ss -Hltn 'sport = :443')" ]]; then
  ss -Hltnp 'sport = :443' > "${work}/output"
  fail "port 443 of this machine is taken before the test begins; run the failed jobs again"
fi

# No request leaves for Let's Encrypt; the install must go on without it.
printf '#!/bin/sh\nexit 1\n' > /usr/local/bin/certbot
chmod 0755 /usr/local/bin/certbot
cat > "${work}/settings" <<'TEXT'
S3_ENDPOINT=https://storage.example.org
S3_BUCKET=test-public
S3_PRIVATE_BUCKET=test-private
S3_ACCESS_KEY_ID=test-key
S3_SECRET_ACCESS_KEY=test-secret
MEDIA_PUBLIC_BASE_URL=https://media.example.org
FCM_SERVICE_ACCOUNT_JSON=
TEXT
installer() {
  bash -s -- --domain "$domain" --email ops@example.org "$@" \
    < "${release}/latest/download/install.sh"
}

# occupy PORT: another program listens there, until `kill "$other"`.
occupy() {
  python3 -m http.server "$1" --bind 127.0.0.1 > /dev/null 2>&1 &
  other=$!
  until [[ -n "$(ss -Hltn "sport = :$1")" ]]; do sleep 0.1; done
}

step "Another web server is named before anything is changed"
occupy 80
refused installer
grep -q 'Port 80 is used by python3' "${work}/output" || { cat "${work}/output"; fail "not named"; }
[[ ! -e /etc/mbc_walkwith ]] || fail "something was changed"
kill "$other"

step "A port asked for by name must be free"
occupy 3020
refused installer --port 3020
[[ ! -e /etc/mbc_walkwith ]] || fail "something was changed"

# 3020 stays taken here, so the app gets the next one and keeps it. The system
# updates its package lists meanwhile, as on a server that has just started.
python3 -c 'import fcntl, time
lock = open("/var/lib/apt/lists/lock", "w")
fcntl.lockf(lock, fcntl.LOCK_EX)
time.sleep(12)' &
sleep 1
step "An install without the storage settings stops before the app starts"
if installer < /dev/null > "${work}/output" 2>&1; then fail "installed without storage"; fi
grep -q "Waiting for the system" "${work}/output" || fail "did not meet the lock"
grep -q 'S3_ENDPOINT' "${work}/output" || { cat "${work}/output"; fail "no reason given"; }
grep -q 'mbcwalkwith deploy' "${work}/output" || fail "no advice given"
if systemctl is-active --quiet mbcwalkwith-api; then fail "started without storage"; fi
expect "free port" "$(setting PORT)" 3021
kill "$other"
secret="$(setting auth_secret)"
database_url="$(setting DATABASE_URL)"

step "The same command with them finishes the install"
installer --settings "${work}/settings"
expect "version" "$(running)" "$first"
expect "kept secret" "$(setting auth_secret)" "$secret"
expect "kept database address" "$(setting DATABASE_URL)" "$database_url"
expect "settings mode" "$(stat -c '%a %U %G' "$backend_env")" "640 root mbcwalkwith"
expect "service user" "$(ps -o user:20= -p "$(systemctl show -p MainPID --value mbcwalkwith-api)" | tr -d " ")" "mbcwalkwith"
expect "listens only locally" "$(ss -Hltn 'sport = :3021' | awk '{ print $4 }')" "127.0.0.1:3021"
expect "Spanish search" "$(database "select 'É' ilike 'é'")" "t"
[[ "$(database 'select count(*) from bible_knowledge_entities')" -gt 0 ]] || fail "no Bible knowledge"

# website VERSION TITLE: a small website, built like the real one.
website() {
  local files="${work}/website"
  rm -rf "$files" && mkdir -p "${files}/assets"
  cat > "${files}/index.html" <<HTML
<!doctype html><html><head>
<!--# include virtual="/event-share-tags/\$event_id" set="event_tags" -->
<!--# if expr="\$event_tags" -->
<!--# echo var="event_tags" encoding="none" -->
<!--# else -->
<meta property="og:title" content="$2" />
<meta property="og:image" content='<!--# echo var="site_origin" -->/share.jpg' />
<!--# endif -->
</head><body><div id="app"></div><script src="/assets/index-1.js"></script></body></html>
HTML
  printf 'console.log("website");%.0s\n' {1..200} > "${files}/assets/index-1.js"
  tar -czf "${work}/website-$1.tar.gz" -C "$files" .
}

step "Without a website the server is its admin Web"
expect "root" "$(status_of "http://${domain}/")" 302
expect "a page of it" "$(status_of "http://${domain}/events/none")" 302
expect "no such page" "$(status_of "http://${domain}/none")" 404

step "A website is put beside the app, and only a website"
website 20990101-0000-aaaaaaa First
refused mbcwalkwith website "${work}/settings"
(cd "$work" && mkdir -p links && ln -sf /etc/passwd links/index.html && touch links/a \
  && tar -czf website-20990101-0000-bbbbbbb.tar.gz -C links .)
refused mbcwalkwith website "${work}/website-20990101-0000-bbbbbbb.tar.gz"
expect "root" "$(status_of "http://${domain}/")" 302
(cd "$work" && mbcwalkwith website website-20990101-0000-aaaaaaa.tar.gz)

step "The site, the admin Web and the API answer"
expect "site" "$(status_of "http://${domain}/")" 200
expect "admin" "$(status_of "http://${domain}/admin/members")" 200
[[ "$(body_of "http://${domain}/admin/members")" == *'/admin/assets/'* ]] || fail "not the admin Web"
expect "missing asset" "$(status_of "http://${domain}/assets/none.js")" 404
# No such event: the page keeps the site's own tags.
expect "no such page" "$(status_of "http://${domain}/none")" 404
[[ "$(body_of "http://${domain}/none")" == *'id="app"'* ]] || fail "a missing page is not the site's own"
# For search engines the site is at https, also before it has a certificate.
[[ "$(body_of "http://${domain}/robots.txt")" == *"Sitemap: https://${domain}/sitemap.xml"* ]] || fail "no robots.txt"
[[ "$(body_of "http://${domain}/sitemap.xml")" == *"<loc>https://${domain}/events</loc>"* ]] || fail "no site map"
expect "event page" "$(status_of "http://${domain}/events/none")" 200
[[ "$(body_of "http://${domain}/events/none")" == *'og:title'*'id="app"'* ]] || fail "no event page"
[[ "$(body_of "http://${domain}/")" == *"content='http://${domain}/share.jpg'"* ]] || fail "no share picture"
script="$(body_of "http://${domain}/" | grep -oE '/assets/index-[^"]+\.js' | head -n 1)"
[[ "$(curl -s -o /dev/null -D - -H 'accept-encoding: gzip' --resolve "*:80:127.0.0.1" \
  "http://${domain}${script}")" == *'Content-Encoding: gzip'* ]] || fail "scripts are not compressed"
expect "tags are not a page" "$(status_of "http://${domain}/event-share-tags/none")" 204
expect "API" "$(status_of "http://${domain}/v1/health")" 200
login="$(curl -s --resolve "*:80:127.0.0.1" -H 'content-type: application/json' \
  -d "{\"email\":\"ops@example.org\",\"password\":\"$(setting DEV_ADMIN_PASSWORD)\"}" \
  "http://${domain}/v1/admin/auth/login")"
[[ "$login" == *accessToken* ]] || fail "the first administrator cannot sign in"
curl -s -o /dev/null --resolve "*:80:127.0.0.1" "http://${domain}/v1/health?query=private-word"
if grep -q private-word /var/log/nginx/*.log; then fail "a query string was logged"; fi

step "Another website, and back to the first"
website 20990102-0000-aaaaaaa Second
mbcwalkwith website "${work}/website-20990102-0000-aaaaaaa.tar.gz"
[[ "$(body_of "http://${domain}/")" == *'content="Second"'* ]] || fail "not the new website"
mbcwalkwith website "${work}/website-20990101-0000-aaaaaaa.tar.gz"
[[ "$(body_of "http://${domain}/")" == *'content="First"'* ]] || fail "not the first website"

step "Nothing new to deploy"
[[ "$(mbcwalkwith deploy)" == *"Already up to date"* ]] || fail "deployed again"

step "A second project's domain is not taken over"
printf 'server {\n listen 80;\n server_name taken.example.org\n   other.example.org;\n}\n' \
  > /etc/nginx/conf.d/other.conf
refused mbcwalkwith ssl --domain other.example.org
rm /etc/nginx/conf.d/other.conf

step "An update, from a release that carried the website itself"
mkdir -p "/opt/mbc_walkwith/releases/${first}/web/public"
sed 's/First/Carried/' "/opt/mbc_walkwith/website/current/index.html" \
  > "/opt/mbc_walkwith/releases/${first}/web/public/index.html"
rm -rf /opt/mbc_walkwith/website
publish 20990101-0000-aaaaaaa ""
mbcwalkwith deploy
[[ "$(body_of "http://${domain}/")" == *'content="Carried"'* ]] || fail "the website is gone"
expect "version" "$(running)" 20990101-0000-aaaaaaa
[[ "$(find /var/backups/mbc_walkwith -name '*.dump' | wc -l)" -ge 2 ]] || fail "no backup"

step "A program that does not start: back to the last version"
publish 20990102-0000-bbbbbbb '[ "$1" = serve ] && exit 1'
refused mbcwalkwith deploy
expect "version" "$(running)" 20990101-0000-aaaaaaa
expect "API" "$(status_of "http://${domain}/v1/health")" 200
[[ ! -e /opt/mbc_walkwith/releases/20990102-0000-bbbbbbb ]] || fail "the failed version was kept"

step "A migration that fails changes nothing"
publish 20990103-0000-ccccccc '[ "$1" = migrate ] && exit 1'
refused mbcwalkwith deploy
expect "version" "$(running)" 20990101-0000-aaaaaaa

step "A damaged download is refused"
publish 20990104-0000-ddddddd ""
printf x >> "${release}/download/20990104-0000-ddddddd/${name}-20990104-0000-ddddddd-${platform}.tar.gz"
refused mbcwalkwith deploy
grep -q checksum "${work}/output" || fail "not for its checksum"
expect "version" "$(running)" 20990101-0000-aaaaaaa

step "An interrupted update goes back"
publish 20990105-0000-eeeeeee '[ "$1" = serve ] && exec sleep 600'
mbcwalkwith deploy > "${work}/output" 2>&1 &
deploying=$!
until_running 20990105-0000-eeeeeee
kill -TERM "$deploying"
if wait "$deploying"; then fail "the interrupted update succeeded"; fi
expect "version" "$(running)" 20990101-0000-aaaaaaa
expect "API" "$(status_of "http://${domain}/v1/health")" 200

step "So does one whose terminal is gone"
publish 20990106-0000-eeeeeee '[ "$1" = serve ] && exec sleep 600'
# What reads its output leaves only once the new version is in place.
mbcwalkwith deploy > >(until [[ -e "${work}/gone" ]]; do sleep 0.2; done) 2>&1 &
deploying=$!
until_running 20990106-0000-eeeeeee
touch "${work}/gone"
sleep 1
kill -HUP "$deploying"
if wait "$deploying"; then fail "the interrupted update succeeded"; fi
expect "version" "$(running)" 20990101-0000-aaaaaaa

step "Switching to a kept version, and refusing another"
mbcwalkwith deploy --version "$first"
expect "version" "$(running)" "$first"
refused mbcwalkwith deploy --version 20990102-0000-bbbbbbb

step "Only the newest five versions stay"
for day in 11 12 13 14 15 16; do
  publish "209901${day}-0000-fffffff" ""
  mbcwalkwith deploy > /dev/null
done
expect "kept" "$(find /opt/mbc_walkwith/releases -mindepth 1 -maxdepth 1 | wc -l)" 5

step "HTTPS once there is a certificate"
# certificate DOMAINS...: in place of Let's Encrypt.
certificate() {
  mkdir -p "/etc/letsencrypt/live/${name}"
  openssl req -x509 -newkey rsa:2048 -nodes -days 2 -subj "/CN=$1" \
    -addext "subjectAltName=$(printf 'DNS:%s\n' "$@" | paste -sd , -)" \
    -keyout "/etc/letsencrypt/live/${name}/privkey.pem" \
    -out "/etc/letsencrypt/live/${name}/fullchain.pem" 2> /dev/null
}
certificate "$domain"
mbcwalkwith ssl --domain "$domain"
expect "site" "$(status_of "https://${domain}/")" 200

step "A domain that gets no certificate changes nothing"
refused mbcwalkwith ssl --admin-domain admin.example.org
expect "redirect" "$(status_of "http://${domain}/")" 301
expect "site" "$(status_of "https://${domain}/")" 200
expect "admin address" "$(setting ADMIN_WEB_ORIGIN)" "https://${domain}"

step "A website elsewhere needs the other two domains"
refused mbcwalkwith ssl --website-elsewhere yes
expect "site" "$(status_of "https://${domain}/")" 200

step "Separate domains"
certificate "$domain" admin.example.org api.example.org
mbcwalkwith ssl --admin-domain admin.example.org --api-domain api.example.org
expect "redirect" "$(status_of "http://${domain}/")" 301
expect "site" "$(status_of "https://${domain}/")" 200
expect "admin root" "$(status_of https://admin.example.org/)" 302
expect "admin" "$(status_of https://admin.example.org/admin/)" 200
expect "admin API" "$(status_of https://admin.example.org/v1/health)" 200
expect "API" "$(status_of https://api.example.org/v1/health)" 200
expect "API domain has no site" "$(status_of https://api.example.org/)" 404
expect "public API address" "$(setting PUBLIC_API_BASE_URL)" "https://api.example.org/v1"

step "The website on another host, and back"
# The certificate no longer has its name, which is what a renewal needs.
certificate admin.example.org api.example.org
mbcwalkwith ssl --website-elsewhere yes
if grep -Eq "server_name[^;]* ${domain}[ ;]" /etc/nginx/conf.d/mbc_walkwith.conf; then fail "nginx still serves the website"; fi
expect "website address" "$(setting PUBLIC_WEB_ORIGIN)" "https://${domain}"
expect "allowed website" "$(curl -sk -o /dev/null -D - --resolve "*:443:127.0.0.1" -H "origin: https://${domain}" \
  https://api.example.org/v1/health | tr -d '\r' | sed -n 's/^access-control-allow-origin: //Ip')" "https://${domain}"
expect "admin" "$(status_of https://admin.example.org/admin/)" 200
expect "API" "$(status_of https://api.example.org/v1/health)" 200
[[ "$(mbcwalkwith status)" == *"on another host"* ]] || fail "the state does not say so"
certificate "$domain" admin.example.org api.example.org
mbcwalkwith ssl --website-elsewhere no
expect "site" "$(status_of "https://${domain}/")" 200

step "A wrong setting does not reach the running app"
sed -i.bak 's/^S3_BUCKET=.*/S3_BUCKET=/' "$backend_env"
refused mbcwalkwith restart
expect "API" "$(status_of "https://${domain}/v1/health")" 200
mv "${backend_env}.bak" "$backend_env"
mbcwalkwith restart

step "Storage settings are tried before they are saved"
# A storage of its own that knows one key and shows its files to everyone.
cat > "${work}/storage.py" <<'PY'
import http.server

files = {}


class Storage(http.server.BaseHTTPRequestHandler):
    def answer(self, status, body=b""):
        self.send_response(status)
        self.send_header("content-length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def allowed(self):
        return "Credential=right-key/" in self.headers.get("authorization", "")

    def do_PUT(self):
        body = self.rfile.read(int(self.headers["content-length"]))
        if self.allowed():
            files[self.path.split("?")[0]] = body
        self.answer(200 if self.allowed() else 403)

    def do_GET(self):
        path = self.path.split("?")[0]
        public = path.startswith("/shown/")
        body = files.get(path.replace("/shown/", "/new-public/", 1))
        if not public and not self.allowed():
            self.answer(403)
        else:
            self.answer(404 if body is None else 200, body or b"")

    def do_DELETE(self):
        files.pop(self.path.split("?")[0], None)
        self.answer(204)


http.server.ThreadingHTTPServer(("127.0.0.1", 9000), Storage).serve_forever()
PY
python3 "${work}/storage.py" 2> /dev/null &
storage=$!
until [[ -n "$(ss -Hltn 'sport = :9000')" ]]; do sleep 0.1; done
before="$(sha256sum "$backend_env")"
# The six answers, then what to do after they did not work.
answers=(http://127.0.0.1:9000 new-public new-private wrong-key secret http://127.0.0.1:9000/shown/)
printf '%s\n' "${answers[@]}" stop | script -qec "mbcwalkwith storage" /dev/null > "${work}/output" \
  && fail "saved a wrong key"
grep -q 'S3_PRIVATE_BUCKET "new-private": access denied' "${work}/output" \
  || { cat "${work}/output"; fail "the reason is not named"; }
expect "settings" "$(sha256sum "$backend_env")" "$before"
answers[3]="right-key"
printf '%s\n' "${answers[@]}" | script -qec "mbcwalkwith storage" /dev/null
expect "key" "$(setting S3_ACCESS_KEY_ID)" "right-key"
expect "address" "$(setting MEDIA_PUBLIC_BASE_URL)" "http://127.0.0.1:9000/shown"
expect "settings mode" "$(stat -c '%a %U %G' "$backend_env")" "640 root mbcwalkwith"
expect "settings files" "$(find /etc/mbc_walkwith -name 'backend.env.*' | wc -l)" 0
expect "API" "$(status_of "https://${domain}/v1/health")" 200
kill "$storage"

step "Backups: by hand, by the timer's service, and readable"
mbcwalkwith backup
systemctl start mbcwalkwith-backup.service
systemctl is-active --quiet mbcwalkwith-backup.timer
newest="$(find /var/backups/mbc_walkwith -name '*.dump' | sort | tail -n 1)"
expect "backup mode" "$(stat -c '%a %U' "$newest")" "600 root"

step "Going back to a backup, but not for a member who left since"
database "insert into users (email, display_name) values ('left@example.org', 'Left'), ('stayed@example.org', 'Stayed')" > /dev/null
mbcwalkwith backup
newest="$(find /var/backups/mbc_walkwith -name '*.dump' | sort | tail -n 1)"
database "insert into audit_logs (action, resource_type, resource_id) select 'member.account.delete', 'member', id::text from users where email = 'left@example.org'" > /dev/null
database "delete from users" > /dev/null
refused mbcwalkwith restore "$newest" < /dev/null
script -qec "mbcwalkwith restore ${newest}" /dev/null <<< "restore"
expect "members" "$(database 'select string_agg(email, $$,$$) from users')" "stayed@example.org"
expect "owner" "$(database "select pg_get_userbyid(datdba) from pg_database where datname = '${name}'")" "$name"
expect "API" "$(status_of "https://${domain}/v1/health")" 200
expect "set aside" "$(database "select count(*) from pg_database where datname like '${name}_replaced_%'")" 1
runuser -u postgres -- dropdb "$(database "select datname from pg_database where datname like '${name}_replaced_%'")"

step "The encrypted copy elsewhere"
sed -i "s|^BACKUP_RESTIC_REPOSITORY=.*|BACKUP_RESTIC_REPOSITORY=/var/lib/mbc_walkwith/test-copy|; s|^AWS_ACCESS_KEY_ID=.*|AWS_ACCESS_KEY_ID=x|; s|^AWS_SECRET_ACCESS_KEY=.*|AWS_SECRET_ACCESS_KEY=x|" /etc/mbc_walkwith/backup.env
mbcwalkwith backup offsite
systemctl start mbcwalkwith-backup.service mbcwalkwith-backup-verify.service mbcwalkwith-backup-restore.service
rm /var/lib/mbc_walkwith/backup/retention_forget_at
systemctl start mbcwalkwith-backup.service
# Three were made today. The last run removes the middle one: restic keeps the
# newest of a day, and the very oldest while the history is still short.
expect "copies of one day" "$(restic -r /var/lib/mbc_walkwith/test-copy \
  --password-file /etc/mbc_walkwith/backup-restic-password snapshots --json \
  | python3 -c 'import json, sys; print(len(json.load(sys.stdin)))')" 2
mbcwalkwith status

step "Uninstalling asks first, and keeps the backups and the database"
refused mbcwalkwith uninstall < /dev/null
expect "API" "$(status_of "https://${domain}/v1/health")" 200
script -qec "mbcwalkwith uninstall" /dev/null <<< "uninstall"
[[ ! -e /opt/mbc_walkwith && ! -e /etc/mbc_walkwith && ! -e /usr/local/bin/mbcwalkwith ]] || fail "files were left"
[[ -n "$(find /var/backups/mbc_walkwith -name '*.dump')" ]] || fail "the backups are gone"
[[ -f "$(find /var/backups/mbc_walkwith -name backup-restic-password)" ]] || fail "the backup password is gone"
expect "database" "$(database 'select count(*) from admin_users')" 1

step "Installing again takes the database back, with what staff changed"
database "delete from bible_knowledge_entities where id <> (select min(id) from bible_knowledge_entities)" > /dev/null
echo "$first" > "${release}/latest/download/latest"
installer --settings "${work}/settings" > /dev/null
expect "version" "$(running)" "$first"
expect "database" "$(database 'select count(*) from admin_users')" 1
expect "Bible knowledge" "$(database 'select count(distinct id) from bible_knowledge_entities')" 1

step "Uninstalling with the database"
printf 'uninstall\ndelete mbc_walkwith\n' | script -qec "mbcwalkwith uninstall --delete-database" /dev/null
expect "databases" "$(runuser -u postgres -- psql -X -tAc "select count(*) from pg_database where datname = 'mbc_walkwith'" postgres)" 0

rm -rf "$work" /usr/local/bin/certbot
printf '\nEverything passed.\n'
