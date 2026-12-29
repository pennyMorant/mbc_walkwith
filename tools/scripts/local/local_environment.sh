#!/usr/bin/env bash
set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
private_dir="${repo_root}/private/local"
backend_env="${private_dir}/backend.env"
admin_env="${private_dir}/admin_web.env"

usage() {
  cat <<'EOF'
Usage: local_environment.sh COMMAND [ARGS...]

Commands:
  init       Create missing private/local files from public examples.
  check      Validate local configuration without printing secret values.
  api        Run the backend with private/local/backend.env.
  admin      Run admin Web on http://127.0.0.1:5173.
  web        Run API and admin Web together.
  help       Show this help.

Private files are never overwritten by init and are excluded from Git.
EOF
}

die() {
  printf 'Error: %s\n' "$*" >&2
  exit 1
}

copy_example() {
  local source="$1"
  local target="$2"
  if [[ -e "$target" ]]; then
    chmod 0600 "$target"
    printf 'Keeping existing %s\n' "${target#"${repo_root}/"}"
    return
  fi
  cp "$source" "$target"
  chmod 0600 "$target"
  printf 'Created %s\n' "${target#"${repo_root}/"}"
}

init_config() {
  mkdir -p "$private_dir"
  chmod 0700 "$private_dir"
  copy_example "${repo_root}/backend/.env.example" "$backend_env"
  copy_example "${repo_root}/apps/admin_web/.env.example" "$admin_env"
}

require_file() {
  local path="$1"
  [[ -f "$path" ]] || die "Missing ${path#"${repo_root}/"}. Run 'bun run local:init' first."
}

env_value() {
  local file="$1"
  local key="$2"
  awk -F= -v key="$key" '$1 == key { sub(/^[^=]*=/, ""); print; exit }' "$file"
}

require_env_key() {
  local file="$1"
  local key="$2"
  [[ -n "$(env_value "$file" "$key")" ]] || die "${file#"${repo_root}/"} is missing ${key}."
}

validate_env_file() {
  local file="$1"
  require_file "$file"
  if ! awk '
    /^[[:space:]]*$/ { next }
    /^[[:space:]]*#/ { next }
    /^[A-Za-z_][A-Za-z0-9_]*=/ { next }
    { invalid = 1 }
    END { exit invalid }
  ' "$file"; then
    die "${file#"${repo_root}/"} contains an invalid environment line."
  fi
}

check_config() {
  validate_env_file "$backend_env"
  validate_env_file "$admin_env"

  require_env_key "$backend_env" NODE_ENV
  require_env_key "$backend_env" PORT
  require_env_key "$backend_env" PUBLIC_API_BASE_URL
  require_env_key "$backend_env" ADMIN_WEB_ORIGIN
  require_env_key "$backend_env" USE_MOCK_DATA
  [[ "$(env_value "$backend_env" NODE_ENV)" == "development" ]] || die "Local backend NODE_ENV must be development."
  [[ "$(env_value "$backend_env" USE_MOCK_DATA)" =~ ^(true|false)$ ]] || die "USE_MOCK_DATA must be true or false."
  if [[ "$(env_value "$backend_env" USE_MOCK_DATA)" != "true" ]]; then
    require_env_key "$backend_env" DATABASE_URL
  fi
  require_env_key "$admin_env" VITE_API_BASE_URL
  local backend_api_url admin_api_url
  backend_api_url="$(env_value "$backend_env" PUBLIC_API_BASE_URL)"
  admin_api_url="$(env_value "$admin_env" VITE_API_BASE_URL)"
  [[ "$backend_api_url" == http://* || "$backend_api_url" == https://* ]] || die "PUBLIC_API_BASE_URL must be an HTTP(S) URL."
  [[ "$admin_api_url" == "$backend_api_url" ]] || die "Admin VITE_API_BASE_URL must match backend PUBLIC_API_BASE_URL."

  printf 'Local configuration is valid. Secret values were not printed.\n'
}

run_api() {
  check_config
  cd "$repo_root"
  exec bun --env-file="$backend_env" --watch backend/src/main.ts
}

run_admin() {
  check_config
  cd "${repo_root}/apps/admin_web"
  exec bun --env-file="$admin_env" run vite --host 127.0.0.1 --port 5173
}

run_web() {
  check_config
  bash "$0" api &
  local api_pid=$!
  bash "$0" admin &
  local admin_pid=$!
  trap "kill ${api_pid} ${admin_pid} 2>/dev/null || true" EXIT INT TERM
  while kill -0 "$api_pid" "$admin_pid" 2>/dev/null; do
    sleep 1
  done
  kill "$api_pid" "$admin_pid" 2>/dev/null || true
  local status=0
  wait "$api_pid" || status=$?
  wait "$admin_pid" || status=$?
  return "$status"
}

command="${1:-help}"
shift || true
case "$command" in
  init) init_config ;;
  check) check_config ;;
  api) run_api ;;
  admin) run_admin ;;
  web) run_web ;;
  help|-h|--help) usage ;;
  *) die "Unknown command: ${command}. Run with 'help' for usage." ;;
esac
