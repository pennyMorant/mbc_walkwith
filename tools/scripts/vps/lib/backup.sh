# shellcheck shell=bash
# The `backup` command. backup.sh does the work, for this command, for a
# deploy and for the timers.

# The timers, in the time zone backup.env names.
write_backup_timers() {
  local timezone unit
  timezone="$(env_value "$backup_env" BACKUP_TIMEZONE)"
  for unit in "$server_scripts_dir"/systemd/"${command_name}"-backup*; do
    sed "s|@TIMEZONE@|${timezone:-UTC}|" "$unit" \
      > "/etc/systemd/system/$(basename "$unit")"
  done
  systemctl daemon-reload
  systemctl enable --now --quiet "${command_name}-backup.timer"
}

backup_command() {
  local helper="${server_scripts_dir}/backup.sh"
  case "${1:-now}" in
    now) "$helper" run ;;
    verify) "$helper" verify ;;
    offsite)
      "$helper" init
      write_backup_timers
      set_env_value "$backup_env" BACKUP_OFFSITE_ENABLED true
      "$helper" run
      systemctl enable --now --quiet \
        "${command_name}-backup-verify.timer" "${command_name}-backup-restore.timer"
      echo "The encrypted copy is on. Keep ${config_dir}/backup-restic-password in the church's password manager too: without it the copy cannot be read."
      ;;
    *) die "Usage: ${command_name} backup [offsite|verify]" ;;
  esac
}

backup_status() {
  local newest
  newest="$(find "$backup_dir" -maxdepth 1 -name '*.dump' -printf '%f\n' 2>/dev/null | sort | tail -n 1)"
  echo "Newest backup:  ${newest:-none}"
  if [[ "$(env_value "$backup_env" BACKUP_OFFSITE_ENABLED)" == "true" ]]; then
    echo "Copy elsewhere: $(sed -n 's/^BACKUP_FINISHED_AT=//p' "/var/lib/${app_id}/backup/latest.env" 2>/dev/null || echo 'none yet')"
  else
    echo "Copy elsewhere: OFF - losing this server loses the data. Run: ${command_name} backup offsite"
  fi
}

rename_database() {
  as_postgres psql -X -q -v ON_ERROR_STOP=1 > /dev/null <<SQL
select pg_terminate_backend(pid) from pg_stat_activity where datname = '$1';
alter database "$1" rename to "$2";
SQL
}

# restore_command DUMP: runs the app on a backup. The current database is set
# aside, not deleted, and comes back when the app does not run on the backup.
restore_command() {
  local dump="${1:-}" version restored="${app_id}_restored" replaced
  replaced="${app_id}_replaced_$(date -u +%Y%m%d%H%M%S)"
  [[ -f "$dump" ]] \
    || die "Usage: ${command_name} restore DUMP. The dumps on this server are in ${backup_dir}."
  version="$(current_version)"
  [[ -n "$version" ]] || die "No version is running yet. Run: ${command_name} deploy"
  pg_restore --list "$dump" > /dev/null || die "${dump} is no readable backup."
  take_lock
  confirm "The app goes back to $(basename "$dump"). What was saved since then stays only in the database ${replaced}." "restore"

  log "Reading the backup into a database of its own"
  as_postgres dropdb --if-exists "$restored" 2> /dev/null
  as_postgres createdb --owner="$app_id" --template=template0 \
    --encoding=UTF8 --locale=C.UTF-8 "$restored"
  if ! as_postgres pg_restore --exit-on-error --no-owner --no-privileges \
    --role="$app_id" --dbname "$restored" < "$dump"; then
    as_postgres dropdb "$restored" || true
    die "The backup could not be read, so nothing was changed."
  fi

  log "Switching to it"
  # From here to the end, or back: the app is stopped in between.
  trap '' INT TERM HUP PIPE
  systemctl stop "$service_name"
  if ! rename_database "$app_id" "$replaced"; then
    systemctl start "$service_name"
    die "The database is in use, so nothing was changed."
  fi
  if rename_database "$restored" "$app_id" \
    && run_program "$version" migrate \
    && delete_members_again "$version" "$replaced" \
    && systemctl restart "$service_name" && wait_until_healthy; then
    log "The app runs on the backup"
    echo "The earlier database is ${replaced}. Once nothing is missing: sudo -u postgres dropdb ${replaced}"
    return 0
  fi
  systemctl stop "$service_name" || true
  rename_database "$app_id" "$restored" || true
  rename_database "$replaced" "$app_id" \
    && systemctl start "$service_name" \
    && die "The app does not run on the backup; it runs on the earlier database again."
  die "The app is stopped. The earlier database is ${replaced}, the backup ${restored}."
}

# delete_members_again VERSION REPLACED: who deleted their account after the
# backup was made is in it again.
delete_members_again() {
  local ids
  if ! ids="$(as_postgres psql -X -tA -v ON_ERROR_STOP=1 -d "$2" \
    -c "select distinct resource_id from audit_logs where action = 'member.account.delete'")"; then
    warn "The earlier database cannot be read: members who deleted their account since the backup are back."
    return 0
  fi
  [[ -n "$ids" ]] || return 0
  # shellcheck disable=SC2086 # one argument for each
  run_program "$1" delete-members $ids
}
