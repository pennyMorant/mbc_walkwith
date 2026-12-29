# shellcheck shell=bash
# Setting up a server. Running it again keeps the settings, the secrets and
# the data, asks only what is still missing, and ends in a deploy.

install_command() {
  local version="" domain="" admin_domain="" api_domain="" email="" settings=""
  local port=""
  while (($#)); do
    (($# >= 2)) || die "$1 needs a value."
    case "$1" in
      --release) version="$2" ;;
      --domain) domain="$2" ;;
      --admin-domain) admin_domain="$2" ;;
      --api-domain) api_domain="$2" ;;
      --email) email="$2" ;;
      --port) port="$2" ;;
      --settings) settings="$2" ;;
      *) die "Unknown option: $1" ;;
    esac
    shift 2
  done
  [[ -n "$version" ]] || die "Install with install.sh; see docs/vps_deployment.md."
  require_supported_system
  take_lock

  # Every question first; nothing after this waits for an answer.
  domain="${domain:-$(env_value "$deploy_env" DOMAIN)}"
  domain="${domain:-$(ask "Website domain (example.org)")}"
  email="${email:-$(env_value "$deploy_env" EMAIL)}"
  email="${email:-$(ask "Administrator email")}"
  [[ -n "$domain" ]] || die "A domain is required: --domain example.org"
  [[ "$email" =~ ^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$ ]] \
    || die "An administrator email is required: --email you@example.org"
  [[ -z "$settings" || -r "$settings" ]] || die "Cannot read ${settings}."
  [[ -z "$port" || "$port" =~ ^[0-9]{2,5}$ ]] || die "--port must be a number."
  refuse_other_web_server
  port="$(choose_port "$port")" || exit 1
  local -a storage_answers=()
  ask_missing_storage "$settings"

  install_packages
  create_service_user
  write_configuration "$email" "$port" "$settings"
  save_domains "$domain" \
    "${admin_domain:-$(env_value "$deploy_env" ADMIN_DOMAIN)}" \
    "${api_domain:-$(env_value "$deploy_env" API_DOMAIN)}" \
    "$(env_value "$deploy_env" WEBSITE_ELSEWHERE | grep . || echo no)"
  prepare_database
  try_new_storage "$version"
  open_firewall
  install_server_scripts "$version"

  # In a process of its own, so a failure still gets to the advice below.
  if ! "${releases_dir}/${version}/server/${command_name}.sh" \
    deploy --continue "$version"; then
    die "The server is set up, but the app is not running yet. When the cause above is fixed, run: ${command_name} deploy"
  fi
  print_summary
}

port_in_use() { [[ -n "$(ss -Hltn "sport = :$1")" ]]; }

# choose_port ASKED: prints the port the API listens on, on this server only;
# visitors reach it through nginx. An installed app keeps its own. Without a
# wish it is the first free one.
choose_port() {
  local port="$default_api_port"
  if [[ -f "$backend_env" ]]; then
    api_port
  elif [[ -n "$1" ]]; then
    ! port_in_use "$1" || die "Port $1 is in use. Without --port a free one is chosen."
    printf '%s' "$1"
  else
    while port_in_use "$port"; do
      port=$((port + 1))
      ((port < default_api_port + 100)) || die "No free port was found. Name one: --port NUMBER"
    done
    printf '%s' "$port"
  fi
}

# Visitors come in on 80 and 443, which nginx shares among its sites but
# cannot share with another program.
refuse_other_web_server() {
  local port program
  for port in 80 443; do
    program="$(ss -Hltnp "sport = :${port}" | { grep -v '"nginx"' || true; } \
      | sed -n 's/.*users:(("\([^"]*\)".*/\1/p' | head -n 1)"
    [[ -z "$program" ]] \
      || die "Port ${port} is used by ${program}. The site needs it for nginx: stop ${program}, then run this again."
  done
}

# A server that has just started updates the lists by itself. apt waits for
# the lock on installing, but not for the one on the lists.
update_package_lists() {
  local attempt problem
  for ((attempt = 0; attempt < 60; attempt += 1)); do
    if problem="$(LC_ALL=C apt-get update -qq 2>&1)"; then
      return 0
    fi
    [[ "$problem" == *"Could not get lock"* ]] || break
    ((attempt > 0)) || echo "Waiting for the system's own update"
    sleep 5
  done
  die "The package lists could not be updated: ${problem}"
}

install_packages() {
  log "Installing nginx, PostgreSQL and tools"
  export DEBIAN_FRONTEND=noninteractive NEEDRESTART_MODE=a
  update_package_lists
  apt-get -o DPkg::Lock::Timeout=300 install -y -qq \
    ca-certificates certbot curl nginx openssl postgresql postgresql-client \
    python3 restic > /dev/null
}

create_service_user() {
  id -u "$service_user" > /dev/null 2>&1 || useradd --system --user-group \
    --home-dir /nonexistent --no-create-home --shell /usr/sbin/nologin \
    "$service_user"
}

# new_file FILE MODE GROUP: an empty file only its owner could ever read.
new_file() { install -m "$2" -o root -g "$3" /dev/null "$1"; }

write_configuration() {
  local email="$1" port="$2" settings="$3" line
  log "Writing the configuration"
  install -d -m 0750 -o root -g "$service_user" "$config_dir"
  install -d -m 0700 -o root -g root "$backup_dir"

  if [[ ! -f "$backend_env" ]]; then
    new_file "$backend_env" 0640 "$service_user"
    cat > "$backend_env" <<TEXT
# Settings of the API. After a change run: ${command_name} restart
# Every setting: backend/.env.production.example in the source.
HOST=127.0.0.1
PORT=${port}
TRUST_PROXY=127.0.0.1
USE_MOCK_DATA=false
DATABASE_URL=
auth_secret=$(openssl rand -hex 48)
app_user_auth_secret=$(openssl rand -hex 48)

# The first administrator, created at the first start. Change the password
# in the admin Web after signing in; it is not read again.
BOOTSTRAP_DEV_ADMIN=true
DEV_ADMIN_EMAIL=${email}
DEV_ADMIN_PASSWORD=$(openssl rand -hex 12)

MEDIA_STORAGE_DRIVER=s3
S3_REGION=auto
S3_FORCE_PATH_STYLE=true
TEXT
  fi
  for line in "${storage_answers[@]}"; do
    set_env_value "$backend_env" "${line%%=*}" "${line#*=}"
  done
  if [[ -n "$settings" ]]; then
    while IFS= read -r line || [[ -n "$line" ]]; do
      [[ "$line" =~ ^[A-Za-z_][A-Za-z0-9_]*= ]] || continue
      set_env_value "$backend_env" "${line%%=*}" "${line#*=}"
    done < "$settings"
  fi

  [[ -f "$deploy_env" ]] || new_file "$deploy_env" 0600 root
  set_env_value "$deploy_env" EMAIL "$email"
  set_env_value "$deploy_env" RELEASE_URL "$(release_url)"

  if [[ ! -f "$backup_env" ]]; then
    new_file "$backup_env" 0600 root
    cat > "$backup_env" <<TEXT
# The daily database backup. It is always written to ${backup_dir}.
# To also keep an encrypted copy elsewhere, fill in a private R2 bucket of its
# own and run: ${command_name} backup offsite
BACKUP_TIMEZONE=America/Los_Angeles
BACKUP_OFFSITE_ENABLED=false
BACKUP_RESTIC_REPOSITORY=
RESTIC_PASSWORD_FILE=${config_dir}/backup-restic-password
AWS_ACCESS_KEY_ID=
AWS_SECRET_ACCESS_KEY=
AWS_DEFAULT_REGION=auto
BACKUP_ALERT_ENABLED=false
BACKUP_ALERT_TO=
BACKUP_ALERT_FROM=
BACKUP_ALERT_RESEND_API_KEY=
TEXT
  fi
  if [[ ! -f "${config_dir}/backup-restic-password" ]]; then
    new_file "${config_dir}/backup-restic-password" 0600 root
    openssl rand -hex 48 > "${config_dir}/backup-restic-password"
  fi
}

as_postgres() { runuser -u postgres -- "$@"; }

postgres_answer() { as_postgres psql -X -v ON_ERROR_STOP=1 -tAc "$1"; }

prepare_database() {
  local password owner port
  log "Preparing the database"
  systemctl enable --now --quiet postgresql
  owner="$(postgres_answer "select pg_get_userbyid(datdba) from pg_database where datname = '${app_id}'")"
  [[ -z "$owner" || "$owner" == "$app_id" ]] \
    || die "The database ${app_id} belongs to ${owner}, not to this app."

  if [[ -z "$(postgres_answer "select 1 from pg_roles where rolname = '${app_id}'")" ]]; then
    as_postgres createuser "$app_id"
  fi
  if [[ -z "$(env_value "$backend_env" DATABASE_URL)" ]]; then
    password="$(openssl rand -hex 32)"
    port="$(postgres_answer 'show port')"
    # On standard input: a command line can be read by every user.
    as_postgres psql -X -q -v ON_ERROR_STOP=1 \
      <<< "alter role \"${app_id}\" login password '${password}'"
    set_env_value "$backend_env" DATABASE_URL \
      "postgres://${app_id}:${password}@127.0.0.1:${port}/${app_id}"
  fi
  # A UTF-8 locale, so a search finds "É" for "é"; the C locale does not.
  [[ -n "$owner" ]] || as_postgres createdb --owner="$app_id" \
    --template=template0 --encoding=UTF8 --locale=C.UTF-8 "$app_id"
}

open_firewall() {
  if command -v ufw > /dev/null && [[ "$(ufw status)" == *"Status: active"* ]]; then
    ufw allow 80/tcp > /dev/null
    ufw allow 443/tcp > /dev/null
  fi
}

print_summary() {
  log "Installed"
  site_status
  cat <<TEXT

First administrator:  $(env_value "$backend_env" DEV_ADMIN_EMAIL)
The password is in ${backend_env} (DEV_ADMIN_PASSWORD);
change it after the first sign-in. An administrator who was already in the
database keeps the password they had.

The API listens on 127.0.0.1:$(api_port); nginx passes requests on to it.
Update later with:    ${command_name} deploy
Backups are only on this server until you run: ${command_name} backup offsite
TEXT
}
