# shellcheck shell=bash
# Names, messages and small helpers every server script uses. install.sh
# starts with a copy of this file (see build_release.sh).

# Everything on the server carries one of these two names, so the app can
# share a server with other projects.
app_id="mbc_walkwith"
command_name="mbcwalkwith"

app_dir="/opt/${app_id}"
releases_dir="${app_dir}/releases"
current_link="${app_dir}/current"
server_scripts_dir="${app_dir}/server"
config_dir="/etc/${app_id}"
backend_env="${config_dir}/backend.env"
deploy_env="${config_dir}/deploy.env"
backup_env="${config_dir}/backup.env"
backup_dir="/var/backups/${app_id}"
service_name="${command_name}-api"
service_user="$command_name"
default_api_port="3020"

log() { printf '\n==> %s\n' "$*"; }
warn() { printf 'Warning: %s\n' "$*" >&2; }
die() {
  printf 'Error: %s\n' "$*" >&2
  exit 1
}

require_root() {
  [[ "$(id -u)" -eq 0 ]] || die "Run this as root, for example with sudo."
}

require_supported_system() {
  local system_id="" system_name="unknown"
  if [[ -r /etc/os-release ]]; then
    system_id="$(. /etc/os-release && printf '%s' "${ID:-}")"
    system_name="$(. /etc/os-release && printf '%s' "${PRETTY_NAME:-unknown}")"
  fi
  [[ "$system_id" == "debian" || "$system_id" == "ubuntu" ]] \
    || die "Debian or Ubuntu is required; this is ${system_name}."
  [[ -d /run/systemd/system ]] || die "This system does not run systemd."
}

# The platform part of a release file's name.
release_platform() {
  case "$(uname -m)" in
    x86_64 | amd64) printf 'linux-x64' ;;
    aarch64 | arm64) printf 'linux-arm64' ;;
    *) die "Unsupported processor: $(uname -m). x64 or ARM64 is required." ;;
  esac
}

# One install, deploy or uninstall at a time. Scripts this one starts or
# becomes, such as the new version's, work under the same lock.
take_lock() {
  [[ -z "${MBC_WALKWITH_LOCKED:-}" ]] || return 0
  exec 9>"/run/lock/${command_name}.lock"
  flock -n 9 || die "Another ${command_name} command is running."
  export MBC_WALKWITH_LOCKED=yes
}

# --- questions --------------------------------------------------------------

# The script itself may arrive on standard input (curl | bash), so answers are
# read from the terminal.
has_terminal() { { : < /dev/tty; } 2>/dev/null; }

# ask LABEL [DEFAULT]: prints the answer.
ask() {
  local answer=""
  if has_terminal; then
    read -r -p "$1${2:+ [$2]}: " answer < /dev/tty 2> /dev/tty || true
  fi
  printf '%s' "${answer:-${2:-}}"
}

ask_secret() {
  local answer=""
  if has_terminal; then
    read -r -s -p "$1: " answer < /dev/tty 2> /dev/tty || true
    printf '\n' > /dev/tty
  fi
  printf '%s' "$answer"
}

# confirm MESSAGE WORD: only the typed word goes on.
confirm() {
  local answer
  answer="$(ask "$1 Type \"$2\" to continue")"
  [[ "$answer" == "$2" ]] || die "Cancelled; nothing was changed."
}

# --- KEY=VALUE files ---------------------------------------------------------

# The service reads these files through systemd, which does not expand
# anything in them; they are never sourced as shell code.
env_value() {
  [[ -f "$1" ]] || return 0
  awk -v key="$2" 'index($0, key "=") == 1 { print substr($0, length(key) + 2); exit }' "$1"
}

# set_env_value FILE KEY VALUE: keeps the file's other lines, owner and mode.
set_env_value() {
  local file="$1" updated
  [[ "$3" != *$'\n'* ]] || die "$2 must be a single line."
  updated="$(ENV_KEY="$2" ENV_VALUE="$3" awk '
    index($0, ENVIRON["ENV_KEY"] "=") == 1 {
      if (!done) print ENVIRON["ENV_KEY"] "=" ENVIRON["ENV_VALUE"]
      done = 1
      next
    }
    { print }
    END { if (!done) print ENVIRON["ENV_KEY"] "=" ENVIRON["ENV_VALUE"] }
  ' "$file")"
  # Renamed over the old file: a full disk must not leave the settings empty.
  cp -p "$file" "${file}.new"
  printf '%s\n' "$updated" > "${file}.new"
  mv "${file}.new" "$file"
}

api_port() {
  local port
  port="$(env_value "$backend_env" PORT)"
  printf '%s' "${port:-$default_api_port}"
}
