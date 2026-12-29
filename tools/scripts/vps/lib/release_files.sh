# shellcheck shell=bash
# Finding, downloading and unpacking a published release. install.sh carries
# a copy of this file too.

# Laid out as GitHub Releases are:
#   <url>/latest/download/latest               the newest version's name
#   <url>/download/<version>/<file>            its files
# build_release.sh writes the publishing repository's address here.
default_release_url="@RELEASE_URL@"

release_url() {
  local url="${MBC_WALKWITH_RELEASE_URL:-}"
  [[ -n "$url" ]] || url="$(env_value "$deploy_env" RELEASE_URL)"
  url="${url:-$default_release_url}"
  [[ "$url" == https://* || "$url" == file:///* ]] \
    || die "The release address must start with https:// or file:///."
  printf '%s' "${url%/}"
}

fetch() {
  curl --fail --location --proto '=https,file' --proto-redir '=https' \
    --retry 3 --connect-timeout 20 --silent --show-error --output "$2" "$1"
}

is_version() { [[ "$1" =~ ^[0-9]{8}-[0-9]{4}-[0-9a-f]{7,12}$ ]]; }

latest_version() {
  local url version file
  url="$(release_url)" || exit 1
  file="$(mktemp)"
  if ! fetch "${url}/latest/download/latest" "$file"; then
    rm -f "$file"
    die "Could not read the latest version from ${url}."
  fi
  version="$(tr -d '[:space:]' < "$file")"
  rm -f "$file"
  is_version "$version" || die "The latest version has an unexpected name."
  printf '%s' "$version"
}

is_unpacked() { [[ -f "${releases_dir}/$1/VERSION" ]]; }

# Leaves the checked files in releases/<version>/.
download_release() {
  local version="$1" url platform name work
  is_version "$version" || die "Not a version: ${version}."
  if is_unpacked "$version"; then
    return 0
  fi
  url="$(release_url)" || exit 1
  platform="$(release_platform)" || exit 1
  name="${app_id}-${version}-${platform}.tar.gz"

  install -d -m 0755 "$app_dir" "$releases_dir"
  # What an interrupted download left behind.
  rm -rf "${releases_dir}"/.incoming-*
  work="$(mktemp -d "${releases_dir}/.incoming-XXXXXX")"

  log "Downloading ${version} (${platform})"
  fetch "${url}/download/${version}/${name}" "${work}/${name}" \
    || die "The download failed."
  fetch "${url}/download/${version}/${name}.sha256" "${work}/${name}.sha256" \
    || die "The checksum download failed."
  (cd "$work" && [[ "$(awk '{ print $2 }' "${name}.sha256")" == "$name" ]] \
    && sha256sum --check --quiet "${name}.sha256") \
    || die "The download does not match its checksum."

  mkdir "${work}/files"
  tar -xzf "${work}/${name}" -C "${work}/files" --no-same-owner --no-same-permissions
  [[ "$(cat "${work}/files/VERSION")" == "$version" ]] \
    || die "The release names another version."
  chmod -R u+rwX,go+rX,go-w "${work}/files"
  rm -rf "${releases_dir:?}/${version}"
  mv "${work}/files" "${releases_dir}/${version}"
  rm -rf "$work"
}
