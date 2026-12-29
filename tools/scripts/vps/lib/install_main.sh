# shellcheck shell=bash
# The end of install.sh: brings the newest release to the server and lets the
# scripts in it do the rest. build_release.sh puts base.sh and
# release_files.sh in front.

main() {
  require_root
  require_supported_system
  if ! command -v curl > /dev/null; then
    apt-get update -qq && apt-get install -y -qq curl ca-certificates
  fi
  take_lock
  local version
  version="$(latest_version)" || exit 1
  download_release "$version"
  exec "${releases_dir}/${version}/server/${command_name}.sh" \
    install --release "$version" "$@"
}

# The last line, so a download cut short runs nothing.
main "$@"
