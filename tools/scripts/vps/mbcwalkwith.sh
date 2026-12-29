#!/usr/bin/env bash
# The server command `mbcwalkwith`. It ships inside every release; the
# installed copy is /opt/mbc_walkwith/server.
set -Eeuo pipefail
umask 022

script_dir="$(cd "$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")" && pwd)"
# shellcheck source=lib/base.sh
. "${script_dir}/lib/base.sh"
# shellcheck source=lib/release_files.sh
. "${script_dir}/lib/release_files.sh"
# shellcheck source=lib/site.sh
. "${script_dir}/lib/site.sh"
# shellcheck source=lib/deploy.sh
. "${script_dir}/lib/deploy.sh"
# shellcheck source=lib/website.sh
. "${script_dir}/lib/website.sh"
# shellcheck source=lib/storage.sh
. "${script_dir}/lib/storage.sh"
# shellcheck source=lib/install.sh
. "${script_dir}/lib/install.sh"
# shellcheck source=lib/backup.sh
. "${script_dir}/lib/backup.sh"
# shellcheck source=lib/uninstall.sh
. "${script_dir}/lib/uninstall.sh"

usage() {
  cat <<TEXT
Usage: ${command_name} COMMAND

  deploy                      Update to the newest version.
  deploy --version VERSION    Switch to a version kept on this server.
  status                      Show the version, services, certificate and backups.
  restart                     Check ${backend_env} and restart with it.
  logs [api|nginx|backup]     Show the last log lines.
  backup                      Back up the database now.
  backup offsite              Turn on the encrypted copy elsewhere (${backup_env}).
  backup verify               Check that encrypted copy.
  restore DUMP                Run on a backup; the current database is set aside.
  ssl [--domain D] [--admin-domain D] [--api-domain D] [--email E]
      [--website-elsewhere yes|no]
                              Set the domains and request the certificate;
                              yes: another host serves the website at D.
  website FILE                Put a build of the website (website-VERSION.tar.gz) at /.
  publish-app FILE            Offer an Android test version (walkwith-1.0.0-2.apk) on the site.
  storage                     Set the Cloudflare R2 storage; it is tried before it is saved.
  import-bible-knowledge      Load the packaged Bible people and places again.
  uninstall [--delete-database]
                              Remove the app; backups stay.
TEXT
}

main() {
  local command="${1:-help}"
  shift || true
  case "$command" in
    help | -h | --help) usage; return 0 ;;
  esac
  require_root
  # Read before leaving the caller's directory.
  if [[ "$command" =~ ^(publish-app|website)$ && -n "${1:-}" ]]; then
    set -- "$(readlink -f "$1")"
  fi
  # postgres and the service user may not enter the caller's directory.
  cd /
  case "$command" in
    install) install_command "$@" ;;
    deploy) deploy_command "$@" ;;
    status) status_command ;;
    restart) restart_command ;;
    logs) logs_command "$@" ;;
    backup) backup_command "$@" ;;
    restore) restore_command "$@" ;;
    ssl) ssl_command "$@" ;;
    website) website_command "$@" ;;
    publish-app) publish_app_command "$@" ;;
    storage) storage_command ;;
    import-bible-knowledge) import_bible_knowledge_command ;;
    uninstall) uninstall_command "$@" ;;
    *) usage >&2; die "Unknown command: ${command}" ;;
  esac
}

# Deploying replaces these files; bash has read all of them by this line.
main "$@"
exit
