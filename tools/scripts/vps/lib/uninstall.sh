# shellcheck shell=bash
# Removing the app. The backups always stay, with the settings needed to read
# and restore them.

uninstall_command() {
  local delete_database="false" saved unit
  case "${1:-}" in
    "") ;;
    --delete-database) delete_database="true" ;;
    *) die "Unknown option: $1" ;;
  esac
  take_lock
  confirm "This removes the app, its settings and its nginx site from this server." "uninstall"
  if [[ "$delete_database" == "true" ]]; then
    confirm "It also deletes the database with every member, gift and sermon." "delete ${app_id}"
  fi

  if [[ -n "$(postgres_answer "select 1 from pg_database where datname = '${app_id}'")" ]]; then
    log "Backing up the database"
    "${script_dir}/backup.sh" local || die "The backup failed, so nothing was removed."
  fi
  saved="${backup_dir}/settings-$(date -u +%Y%m%dT%H%M%SZ)"
  cp -a "$config_dir" "$saved"

  log "Removing the app"
  for unit in /etc/systemd/system/"${command_name}"-*; do
    [[ -e "$unit" ]] || continue
    systemctl disable --now --quiet "$(basename "$unit")" 2>/dev/null || true
    rm -f "$unit"
  done
  systemctl daemon-reload
  rm -rf "$nginx_site" "$nginx_snippets" "$acme_dir"
  systemctl reload nginx || true
  if [[ -d "$certificate_dir" ]]; then
    certbot delete --non-interactive --cert-name "$app_id" || true
  fi
  if [[ "$delete_database" == "true" ]]; then
    as_postgres dropdb --if-exists --force "$app_id"
    as_postgres dropuser --if-exists "$app_id"
  fi
  rm -rf "${app_dir:?}" "${config_dir:?}" "/var/lib/${app_id:?}"
  rm -f "/usr/local/bin/${command_name}"
  userdel "$service_user" 2>/dev/null || true

  echo "Removed. Backups and settings are in ${backup_dir}."
  [[ "$delete_database" == "true" ]] || echo "The database ${app_id} is still in PostgreSQL."
}
