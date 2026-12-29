# shellcheck shell=bash
# The church's website: a build of its own, in files the app's releases do not
# carry. nginx serves what `current` names (nginx/web.conf).

website_dir="${app_dir}/website"
website_link="${website_dir}/current"
kept_websites=3

current_website() {
  [[ -f "${website_link}/index.html" ]] || return 0
  basename "$(readlink -f "$website_link")"
}

# Renamed over the old link, so there is always one.
switch_website() {
  ln -sfn "$1" "${website_link}.new"
  mv -T "${website_link}.new" "$website_link"
}

# website_command FILE: website-<version>.tar.gz, with index.html on top. An
# older file again goes back to it.
website_command() {
  local file="${1:-}" version unpacked
  [[ -n "$file" && -f "$file" ]] \
    || die "Name the file: ${command_name} website website-20260101-0900-abcdef0.tar.gz"
  version="$(basename "$file" .tar.gz)"
  version="${version#website-}"
  is_version "$version" || die "$(basename "$file") is not named like website-20260101-0900-abcdef0.tar.gz."
  [[ -d "$app_dir" ]] || die "The app is not installed on this server."
  take_lock
  install -d -m 0755 "$website_dir"
  unpacked="$(mktemp -d "${website_dir}/.new.XXXXXX")"
  # shellcheck disable=SC2064 # this directory
  trap "rm -rf '${unpacked}'" EXIT
  tar --no-same-owner -xzf "$file" -C "$unpacked" || die "The file is damaged."
  [[ -f "${unpacked}/index.html" ]] || die "There is no index.html in it."
  # A link could show any file of this server.
  [[ -z "$(find "$unpacked" ! -type f ! -type d -print -quit)" ]] \
    || die "It holds something other than files."
  chmod -R u=rwX,go=rX "$unpacked"
  rm -rf "${website_dir:?}/${version}"
  mv "$unpacked" "${website_dir}/${version}"
  switch_website "$version"
  remove_old_websites
  echo "The website is now ${version}."
}

remove_old_websites() {
  local entry kept
  kept=" $(current_website) $(find "$website_dir" -mindepth 1 -maxdepth 1 -type d -printf '%f\n' \
    | sort -r | head -n "$kept_websites" | paste -sd ' ' -) "
  while IFS= read -r entry; do
    [[ "$kept" == *" ${entry} "* ]] || rm -rf "${website_dir:?}/${entry}"
  done < <(find "$website_dir" -mindepth 1 -maxdepth 1 -type d -printf '%f\n')
}

# keep_carried_website VERSION: releases once carried the website. The first
# one without it must not take it from the server.
keep_carried_website() {
  local carried="${releases_dir}/$1/web/public"
  [[ -n "$1" && -z "$(current_website)" && -f "${carried}/index.html" ]] || return 0
  log "Keeping the website of ${1}"
  install -d -m 0755 "$website_dir"
  rm -rf "${website_dir:?}/$1"
  cp -R "$carried" "${website_dir}/$1"
  switch_website "$1"
}
