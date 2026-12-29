# shellcheck shell=bash
# Updating, switching versions, and the state of the running app.

kept_releases=5
health_attempts=30
health_delay_seconds=2

current_version() {
  local target
  target="$(readlink -f "$current_link" 2>/dev/null || true)"
  [[ -n "$target" && -d "$target" ]] && basename "$target" || true
}

# A version that once passed its health check here. Only those are kept,
# listed and switched back to.
is_proven() { [[ -f "${releases_dir}/$1/.proven" ]]; }

proven_versions() {
  local dir
  for dir in "$releases_dir"/*/; do
    if [[ -f "${dir}.proven" ]]; then
      basename "$dir"
    fi
  done | sort -r
}

# Runs one command of a release's program as the service runs it: same user,
# and the environment file read by the same reader. program_env names another
# file, to try settings.
run_program() {
  local version="$1"
  shift
  systemd-run --quiet --collect --wait --pipe \
    --property="User=${service_user}" \
    --property="EnvironmentFile=${program_env:-$backend_env}" \
    --property=NoNewPrivileges=true \
    --property=PrivateTmp=true \
    "${releases_dir}/${version}/${app_id}" "$@" < /dev/null
}

is_healthy() {
  curl --fail --silent --max-time 5 --output /dev/null \
    "http://127.0.0.1:$(api_port)/v1/health"
}

wait_until_healthy() {
  local attempt
  for ((attempt = 1; attempt <= health_attempts; attempt += 1)); do
    if is_healthy; then
      return 0
    fi
    sleep "$health_delay_seconds"
  done
  return 1
}

# Points `current` and the service at a version and restarts it.
switch_to() {
  local version="$1"
  install -m 0644 \
    "${releases_dir}/${version}/server/systemd/${service_name}.service" \
    "/etc/systemd/system/${service_name}.service" || return 1
  # Renamed over the old link, so there is always one.
  ln -sfn "releases/${version}" "${current_link}.new" || return 1
  mv -T "${current_link}.new" "$current_link" || return 1
  systemctl daemon-reload || return 1
  systemctl enable --quiet "$service_name" || return 1
  systemctl restart "$service_name"
}

# restore_version VERSION: after a failed switch. Without one, nothing runs.
restore_version() {
  trap '' INT TERM HUP PIPE
  # The terminal may be gone: a message that cannot be written must not stop
  # the way back.
  set +e
  if [[ -z "$1" ]]; then
    systemctl disable --now --quiet "$service_name" || true
    rm -f "$current_link"
    warn "There is no earlier version to go back to; the app is stopped."
    return
  fi
  log "Going back to ${1}"
  if switch_to "$1" && wait_until_healthy; then
    echo "${1} is running again."
  else
    warn "${1} does not answer either. See: ${command_name} logs api"
  fi
}

# The running version, or the newest that was healthy when the running one
# never was: an update cut off half way leaves such a one.
version_to_go_back_to() {
  local running
  running="$(current_version)"
  if [[ -n "$running" ]] && is_proven "$running"; then
    printf '%s' "$running"
  else
    proven_versions | awk -v new="$1" '$0 != new && !found { printf "%s", $0; found = 1 }'
  fi
}

# activate VERSION: switches, and goes back unless the version gets healthy.
activate() {
  local version="$1" previous
  previous="$(version_to_go_back_to "$version")"
  # A closed terminal or Ctrl-C must not leave an unchecked version running.
  # shellcheck disable=SC2064
  trap "restore_version '${previous}'; exit 1" INT TERM HUP
  log "Starting ${version}"
  if switch_to "$version" && wait_until_healthy; then
    trap - INT TERM HUP
    return 0
  fi
  journalctl -u "$service_name" -n 30 --no-pager || true
  restore_version "$previous"
  trap - INT TERM HUP
  return 1
}

deploy_command() {
  local version="" continued="false"
  while (($#)); do
    case "$1" in
      --version) version="${2:-}"; shift 2 || die "--version needs a value." ;;
      --continue) version="${2:-}"; continued="true"; shift 2 ;;
      *) die "Unknown option: $1" ;;
    esac
  done
  [[ -f "$backend_env" ]] || die "The app is not installed on this server."
  take_lock

  if [[ "$continued" == "true" ]]; then
    deploy_release "$version"
  elif [[ -n "$version" ]]; then
    switch_to_kept_version "$version"
  else
    version="$(latest_version)" || exit 1
    if [[ "$version" == "$(current_version)" ]] && is_proven "$version" && is_healthy; then
      echo "Already up to date: ${version}"
      return 0
    fi
    # Names start with the date. An older program does not know the newer
    # database.
    [[ ! "$version" < "$(current_version)" ]] \
      || die "The newest release, ${version}, is older than the running $(current_version). To go back, name a kept version: ${command_name} deploy --version VERSION"
    download_release "$version"
    # The new version knows best how to put itself in place.
    exec "${releases_dir}/${version}/server/${command_name}.sh" \
      deploy --continue "$version"
  fi
}

switch_to_kept_version() {
  local version="$1"
  if ! is_version "$version" || ! is_proven "$version"; then
    echo "Versions kept on this server:"
    proven_versions
    die "${version} is not one of them."
  fi
  run_program "$version" check-config > /dev/null \
    || die "${version} does not accept the configuration."
  activate "$version" || die "${version} did not start."
  echo "Now running ${version}. The database was not changed back."
}

# The release is unpacked; these are its own scripts.
deploy_release() {
  local version="$1" previous
  previous="$(current_version)"
  is_unpacked "$version" || die "Version ${version} is not unpacked."

  log "Checking ${version}"
  [[ "$(run_program "$version" version)" == "$version" ]] \
    || die "The new program does not run on this server."
  run_program "$version" check-config \
    || die "Correct ${backend_env}, then run: ${command_name} deploy"

  log "Backing up the database"
  "${script_dir}/backup.sh" local \
    || die "The backup failed, so nothing was changed."

  log "Migrating the database"
  run_program "$version" migrate \
    || die "The migration failed and was undone; ${previous:-no version} is still running."

  keep_carried_website "$previous"
  if ! activate "$version"; then
    is_proven "$version" || rm -rf "${releases_dir:?}/${version}"
    die "${version} did not get healthy."
  fi
  touch "${releases_dir}/${version}/.proven"

  install_server_scripts "$version"
  write_site || warn "The nginx configuration was not updated."
  remove_old_releases
  # Also when the first install stopped half way and this finishes it.
  load_missing_bible_knowledge "$version"
  if [[ -z "$previous" ]] && ! certificate_covers_site; then
    request_certificate || warn_no_certificate
  fi
  log "Now running ${version}"
}

# Only into an empty database: loading overwrites what staff changed.
load_missing_bible_knowledge() {
  [[ "$(as_postgres psql -X -tA -d "$app_id" \
    -c 'select exists (select from bible_knowledge_entities)')" == "f" ]] || return 0
  log "Loading the packaged Bible people and places"
  run_program "$1" import-bible-knowledge > /dev/null \
    || warn "Not loaded. Later: ${command_name} import-bible-knowledge"
}

# The installed command and the backup timer follow the running version.
install_server_scripts() {
  local source="${releases_dir}/$1/server"
  rm -rf "${server_scripts_dir}.new"
  cp -R "$source" "${server_scripts_dir}.new"
  rm -rf "$server_scripts_dir"
  mv "${server_scripts_dir}.new" "$server_scripts_dir"
  ln -sfn "${server_scripts_dir}/${command_name}.sh" "/usr/local/bin/${command_name}"
  write_backup_timers
}

# Keeps the newest proven versions and the running one; older ones, versions
# that failed and cut-off downloads go.
remove_old_releases() {
  local kept entry
  kept=" $(current_version) $(proven_versions | awk -v n="$kept_releases" 'NR <= n' | paste -sd ' ' -) "
  while IFS= read -r entry; do
    [[ "$kept" == *" ${entry} "* ]] || rm -rf "${releases_dir:?}/${entry}"
  done < <(find "$releases_dir" -mindepth 1 -maxdepth 1 -printf '%f\n')
}

restart_command() {
  local version
  version="$(current_version)"
  [[ -n "$version" ]] || die "No version is running yet. Run: ${command_name} deploy"
  take_lock
  run_program "$version" check-config \
    || die "Correct ${backend_env}; the app still runs with the earlier settings."
  systemctl restart "$service_name"
  wait_until_healthy || die "The app does not answer. See: ${command_name} logs api"
  echo "Restarted."
}

import_bible_knowledge_command() {
  local version
  version="$(current_version)"
  [[ -n "$version" ]] || die "No version is running yet."
  confirm "Changes staff made to the packaged people and places will be overwritten." "import"
  run_program "$version" import-bible-knowledge
}

state_of() { systemctl is-active "$1" 2>/dev/null || true; }

status_command() {
  local version newest
  version="$(current_version)"
  newest="$(latest_version 2>/dev/null)" || newest="unknown (no answer)"
  echo "Version:        ${version:-none}"
  echo "Newest:         ${newest}"
  echo "Website:        $(current_website | grep . || echo none)"
  echo "Kept versions:  $(proven_versions | paste -sd ' ' -)"
  echo "App:            $(state_of "$service_name"), $(is_healthy && echo healthy || echo 'NOT healthy')"
  echo "nginx:          $(state_of nginx)"
  echo "Database:       $(state_of postgresql)"
  site_status
  backup_status
}

logs_command() {
  case "${1:-api}" in
    api) journalctl -u "$service_name" -n 200 --no-pager ;;
    nginx) journalctl -u nginx -n 100 --no-pager; tail -n 100 /var/log/nginx/error.log ;;
    backup) journalctl -u "${command_name}-backup" -n 200 --no-pager ;;
    *) die "Logs are kept for api, nginx and backup." ;;
  esac
}
