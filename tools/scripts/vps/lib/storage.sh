# shellcheck shell=bash
# The storage (Cloudflare R2) of pictures and sermon audio.

# KEY=label of the storage settings the API does not start without.
storage_questions=(
  "S3_ENDPOINT=R2 endpoint (https://<account-id>.r2.cloudflarestorage.com)"
  "S3_BUCKET=Public media bucket"
  "S3_PRIVATE_BUCKET=Private media bucket (another one)"
  "S3_ACCESS_KEY_ID=R2 access key ID"
  "S3_SECRET_ACCESS_KEY=R2 secret access key"
  "MEDIA_PUBLIC_BASE_URL=Public media address (https://media.example.org)"
)

# Fills storage_answers with KEY=VALUE, for what neither the installed
# settings nor the file named has.
ask_missing_storage() {
  local question key
  for question in "${storage_questions[@]}"; do
    key="${question%%=*}"
    if [[ -n "$(env_value "$backend_env" "$key")" ]] \
      || { [[ -n "$1" ]] && [[ -n "$(env_value "$1" "$key")" ]]; }; then
      continue
    fi
    storage_answers+=("${key}=$(ask_storage_setting "$key" "${question#*=}" "")")
  done
}

# ask_storage_setting KEY LABEL PRESENT: Enter keeps the present value.
ask_storage_setting() {
  local value
  if [[ "$1" == "S3_SECRET_ACCESS_KEY" ]]; then
    value="$(ask_secret "$2, not shown while typing${3:+ [Enter keeps the present one]}")"
    value="${value:-$3}"
  else
    value="$(ask "$2" "$3")"
  fi
  # What copying from a web page brings along.
  value="$(printf '%s' "$value" | tr -d '[:space:]')"
  printf '%s' "${value%/}"
}

# Whether a version stores and reads files with the settings of a file.
storage_works() { program_env="$2" run_program "$1" check-storage; }

# change_storage VERSION: asks until the storage works. Only then the
# settings are saved; "stop" leaves them as they were and fails.
change_storage() {
  local version="$1" tried question key
  tried="$(mktemp "${config_dir}/backend.env.XXXXXX")"
  # shellcheck disable=SC2064 # this file
  trap "rm -f '${tried}'" EXIT
  cp -p "$backend_env" "$tried"
  while true; do
    printf '\n'
    for question in "${storage_questions[@]}"; do
      key="${question%%=*}"
      set_env_value "$tried" "$key" \
        "$(ask_storage_setting "$key" "${question#*=}" "$(env_value "$tried" "$key")")"
    done
    log "Trying the storage"
    if storage_works "$version" "$tried"; then
      mv "$tried" "$backend_env"
      echo "Files are stored, read and shown."
      return 0
    fi
    if [[ "$(ask "Enter corrects the settings, \"stop\" ends")" == "stop" ]]; then
      rm -f "$tried"
      return 1
    fi
  done
}

# After the settings are written, while installing.
try_new_storage() {
  local key
  for key in "${storage_questions[@]%%=*}"; do
    # The app does not start without it, and says so.
    [[ -n "$(env_value "$backend_env" "$key")" ]] || return 0
  done
  log "Trying the storage"
  if storage_works "$1" "$backend_env"; then
    echo "Files are stored, read and shown."
  elif ! has_terminal || ! change_storage "$1"; then
    warn "Pictures and sermon audio do not work yet. Later: ${command_name} storage"
  fi
}

storage_command() {
  local version buckets
  [[ -f "$backend_env" ]] || die "The app is not installed on this server."
  has_terminal || die "This command asks for the settings; run it in a terminal."
  version="$(current_version)"
  # Before the first start: the one that was unpacked.
  [[ -n "$version" ]] || version="$(find "$releases_dir" -mindepth 1 -maxdepth 1 \
    -name '[0-9]*' -printf '%f\n' | sort | tail -n 1)"
  [[ -n "$version" ]] || die "No version is on this server yet. Run: ${command_name} deploy"
  take_lock
  buckets="$(media_buckets)"
  [[ -z "$(current_version)" ]] \
    || echo "Files uploaded so far stay in their buckets (${buckets}); with other buckets they are not found."
  change_storage "$version" || die "Nothing was changed."
  if [[ -z "$(current_version)" ]]; then
    echo "Saved. Now run: ${command_name} deploy"
    return 0
  fi
  systemctl restart "$service_name"
  wait_until_healthy || die "The app does not answer. See: ${command_name} logs api"
  echo "The app uses this storage now."
}

# publish_app_command FILE. The service user may not read the caller's files,
# so the program gets a copy.
publish_app_command() {
  local file="${1:-}" version copy status=0
  [[ -n "$file" && -f "$file" ]] || die "Name the file: ${command_name} publish-app walkwith-1.0.0-2.apk"
  version="$(current_version)"
  [[ -n "$version" ]] || die "No version is running yet."
  copy="$(mktemp -d "${releases_dir}/.app.XXXXXX")"
  # shellcheck disable=SC2064 # this directory
  trap "rm -rf '${copy}'" EXIT
  chmod 0755 "$copy"
  install -m 0644 "$file" "${copy}/$(basename "$file")"
  run_program "$version" publish-app "${copy}/$(basename "$file")" || status=$?
  rm -rf "$copy"
  [[ "$status" == 0 ]] || die "Nothing was changed on the site."
}

media_buckets() {
  printf '%s and %s' "$(env_value "$backend_env" S3_BUCKET)" \
    "$(env_value "$backend_env" S3_PRIVATE_BUCKET)"
}
