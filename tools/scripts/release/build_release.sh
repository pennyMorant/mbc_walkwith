#!/usr/bin/env bash
# Builds what a server installs (docs/vps_deployment.md): for each platform an
# archive with the program, the admin Web, the migrations and the server scripts,
# and install.sh. The result is laid out as GitHub Releases serves it:
#   dist/release/download/<version>/...
#   dist/release/latest/download/{install.sh,latest}
# It carries no secret and no domain. Runs on macOS and Linux.
set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
cd "$repo_root"

die() {
  echo "Error: $*" >&2
  exit 1
}

release_url="${MBC_WALKWITH_RELEASE_URL:-https://github.com/pennyMorant/mbc_walkwith/releases}"
output="${repo_root}/dist/release"
scripts="tools/scripts/vps"
platforms=(linux-x64 linux-arm64)

# Newer commits sort after older ones.
version="${MBC_WALKWITH_VERSION:-$(TZ=UTC git log -1 --date=format-local:%Y%m%d-%H%M --format=%cd)-$(git rev-parse --short=7 HEAD)}"
[[ "$version" =~ ^[0-9]{8}-[0-9]{4}-[0-9a-f]{7,12}$ ]] || die "Unexpected version: ${version}"

files="${output}/download/${version}"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
rm -rf "$files" "${output}/latest"
mkdir -p "$files" "${output}/latest/download" "${work}/common/web"

# with_release_url FILE...: the scripts, with the address to update from.
with_release_url() { cat "$@" | sed "s|@RELEASE_URL@|${release_url}|"; }

checksum() {
  if command -v sha256sum > /dev/null; then sha256sum "$1"; else shasum -a 256 "$1"; fi
}

echo "Building the admin Web of ${version}"
# Every domain serves the API at /v1 and the admin Web at /admin/.
VITE_API_BASE_URL=/v1 VITE_ADMIN_BASE_PATH=/admin/ bun run build:admin
cp -R apps/admin_web/dist "${work}/common/web/admin"

mkdir -p "${work}/common/data"
cp -R backend/migrations "${work}/common/migrations"
cp -R backend/assets/bible_knowledge "${work}/common/data/bible_knowledge"
printf '%s\n' "$version" > "${work}/common/VERSION"

server="${work}/common/server"
mkdir -p "$server/lib"
cp -R "$scripts/systemd" "$scripts/nginx" "$server/"
cp "$scripts/mbcwalkwith.sh" "$scripts/backup.sh" "$server/"
for part in "$scripts"/lib/*.sh; do
  [[ "$part" == */install_main.sh ]] || with_release_url "$part" > "$server/lib/$(basename "$part")"
done

for platform in "${platforms[@]}"; do
  echo "Building the program for ${platform}"
  target="bun-${platform}"
  # The baseline build also runs on older x64 servers without AVX2.
  [[ "$platform" != "linux-x64" ]] || target+="-baseline"
  package="${work}/${platform}"
  cp -R "${work}/common" "$package"
  # Bun writes NODE_ENV into the program, and "development" unless told, which
  # would turn off every production check.
  bun build backend/src/cli.ts --compile --target="$target" \
    --define 'process.env.NODE_ENV="production"' \
    --no-compile-autoload-dotenv --no-compile-autoload-bunfig \
    --define "MBC_WALKWITH_VERSION=\"${version}\"" \
    --outfile "${package}/mbc_walkwith"
  chmod 0755 "${package}/mbc_walkwith" "${package}"/server/*.sh

  name="mbc_walkwith-${version}-${platform}.tar.gz"
  COPYFILE_DISABLE=1 tar --no-xattrs -czf "${files}/${name}" -C "$package" .
  (cd "$files" && checksum "$name" > "${name}.sha256")
done

{
  printf '#!/usr/bin/env bash\n'
  printf '# Installs MBC WalkWith on a Debian or Ubuntu server:\n'
  printf '#   curl -fsSL %s/latest/download/install.sh | sudo bash\n' "$release_url"
  printf 'set -Eeuo pipefail\numask 022\n\n'
  with_release_url "$scripts/lib/base.sh" "$scripts/lib/release_files.sh" "$scripts/lib/install_main.sh"
} > "${output}/latest/download/install.sh"
bash -n "${output}/latest/download/install.sh"
printf '%s\n' "$version" > "${output}/latest/download/latest"

echo "Release ${version}:"
ls -lh "$files"
