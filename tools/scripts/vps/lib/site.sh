# shellcheck shell=bash
# The nginx site, its domains and the certificate.
#
# Every domain answers /v1/ from the API itself, and the admin Web is always
# at /admin/, so one release fits every domain.

nginx_site="/etc/nginx/conf.d/${app_id}.conf"
nginx_snippets="/etc/nginx/${app_id}"
certificate_dir="/etc/letsencrypt/live/${app_id}"
acme_dir="/var/www/${app_id}"

is_ip_address() { [[ "$1" =~ ^[0-9]+(\.[0-9]+){3}$ ]]; }

is_domain() {
  [[ "$1" =~ ^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9]$ ]]
}

# Whether another host serves the website (docs/vps_deployment.md): DOMAIN is
# then only its name, and neither nginx nor the certificate here has it.
website_is_elsewhere() {
  [[ "$(env_value "$deploy_env" WEBSITE_ELSEWHERE)" == "yes" ]]
}

site_domains() {
  local key value
  for key in DOMAIN ADMIN_DOMAIN API_DOMAIN; do
    value="$(env_value "$deploy_env" "$key")"
    [[ "$key" != "DOMAIN" ]] || ! website_is_elsewhere || continue
    [[ -z "$value" ]] || echo "$value"
  done | awk '!seen[$0]++'
}

# save_domains DOMAIN ADMIN_DOMAIN API_DOMAIN WEBSITE_ELSEWHERE: checks them and
# tells the app.
save_domains() {
  local domain="${1,,}" admin="${2,,}" api="${3,,}" elsewhere="$4"
  local name scheme="https"
  [[ "$admin" != "$domain" ]] || admin=""
  [[ "$api" != "$domain" ]] || api=""
  if is_ip_address "$domain"; then
    [[ -z "$admin$api" ]] || die "Separate domains need a domain, not an IP address."
    scheme="http"
  fi
  for name in "$domain" "$admin" "$api"; do
    [[ -z "$name" ]] || is_domain "$name" || is_ip_address "$name" \
      || die "Not a domain name: ${name}"
    [[ -z "$name" ]] || refuse_taken_domain "$name"
  done
  [[ -n "$domain" ]] || die "A domain is required."
  [[ -z "$admin" || "$admin" != "$api" ]] \
    || die "The admin and API domains must differ."

  [[ "$elsewhere" != "yes" || (-n "$admin" && -n "$api") ]] \
    || die "With the website elsewhere the admin Web and the API need domains of their own (--admin-domain, --api-domain)."

  set_env_value "$deploy_env" DOMAIN "$domain"
  set_env_value "$deploy_env" WEBSITE_ELSEWHERE "$elsewhere"
  set_env_value "$deploy_env" ADMIN_DOMAIN "$admin"
  set_env_value "$deploy_env" API_DOMAIN "$api"
  set_env_value "$backend_env" PUBLIC_WEB_ORIGIN "${scheme}://${domain}"
  set_env_value "$backend_env" ADMIN_WEB_ORIGIN "${scheme}://${admin:-$domain}"
  set_env_value "$backend_env" PUBLIC_API_BASE_URL "${scheme}://${api:-$domain}/v1"
}

# Another project's site on this server may already answer the domain.
refuse_taken_domain() {
  local file names
  for file in /etc/nginx/conf.d/*.conf /etc/nginx/sites-enabled/*; do
    [[ -f "$file" && "$file" != "$nginx_site" ]] || continue
    names="$(tr '\n\t' '  ' < "$file" | { grep -oE 'server_name [^;]*;' || true; } | tr ';' ' ')"
    [[ "$(tr '\n' ' ' <<< "$names")" != *" $1 "* ]] \
      || die "$1 is already used by ${file}."
  done
}

certificate_covers() {
  [[ -f "${certificate_dir}/fullchain.pem" ]] \
    && [[ "$(openssl x509 -in "${certificate_dir}/fullchain.pem" -noout \
      -checkhost "$1")" == *"does match certificate"* ]]
}

certificate_covers_site() {
  local domain
  while IFS= read -r domain; do
    certificate_covers "$domain" || return 1
  done < <(site_domains)
}

write_site() {
  local source previous
  source="$(readlink -f "$current_link")/server/nginx"
  [[ -d "$source" && -n "$(site_domains)" ]] || return 0
  previous="$(mktemp -d)"
  cp -a "$nginx_site" "$nginx_snippets" "$previous/" 2>/dev/null || true

  install -d -m 0755 "$nginx_snippets" "$acme_dir"
  sed "s|@API_PORT@|$(api_port)|" "${source}/api.conf" > "${nginx_snippets}/api.conf"
  install -m 0644 "${source}/web.conf" "${source}/headers.conf" "$nginx_snippets/"
  site_configuration > "$nginx_site"

  if ! nginx -t 2> "${previous}/problem"; then
    cat "${previous}/problem" >&2
    rm -rf "$nginx_site" "$nginx_snippets"
    cp -a "${previous}/${app_id}.conf" "$nginx_site" 2>/dev/null || true
    cp -a "${previous}/${app_id}" "$nginx_snippets" 2>/dev/null || true
    rm -rf "$previous"
    return 1
  fi
  rm -rf "$previous"
  systemctl enable --quiet nginx
  systemctl reload-or-restart nginx
}

site_configuration() {
  local domain admin api name
  local -a secure=()
  domain="$(env_value "$deploy_env" DOMAIN)"
  admin="$(env_value "$deploy_env" ADMIN_DOMAIN)"
  api="$(env_value "$deploy_env" API_DOMAIN)"
  # Each on its own: a new domain without a certificate yet must not take
  # HTTPS from the others.
  for name in $(site_domains); do
    if certificate_covers "$name"; then secure+=("$name"); fi
  done

  cat <<TEXT
# Written by ${command_name}; changes here are overwritten.

# Paths only: a query string can carry a search term, an email address or a
# filter, and a referer can carry another page's.
log_format ${app_id} '\$remote_addr - [\$time_local] "\$request_method \$uri \$server_protocol" '
                        '\$status \$body_bytes_sent \$request_time "\$http_user_agent"';
TEXT
  if ((${#secure[@]} > 0)); then
    cat <<TEXT

server {
$(listen_lines 80)
  server_name ${secure[*]};
  access_log /var/log/nginx/${app_id}.log ${app_id};
  location ^~ /.well-known/acme-challenge/ { root ${acme_dir}; }
  location / { return 301 https://\$host\$request_uri; }
}
TEXT
  fi
  website_is_elsewhere \
    || site_server "$domain" "  include ${nginx_snippets}/web.conf;"
  [[ -z "$admin" ]] || site_server "$admin" \
    "  include ${nginx_snippets}/web.conf;
  location = / { return 302 /admin/; }"
  [[ -z "$api" ]] || site_server "$api" "  location / { return 404; }"
}

listen_lines() {
  echo "  listen $1;"
  [[ ! -f /proc/net/if_inet6 ]] || echo "  listen [::]:$1;"
}

# site_server DOMAIN BODY
site_server() {
  printf '\nserver {\n'
  if certificate_covers "$1"; then
    listen_lines "443 ssl"
    cat <<TEXT
  ssl_certificate ${certificate_dir}/fullchain.pem;
  ssl_certificate_key ${certificate_dir}/privkey.pem;
  ssl_protocols TLSv1.2 TLSv1.3;
  add_header Strict-Transport-Security "max-age=31536000" always;
TEXT
  else
    listen_lines 80
  fi
  cat <<TEXT
  server_name $1;
  access_log /var/log/nginx/${app_id}.log ${app_id};
  include ${nginx_snippets}/headers.conf;
  include ${nginx_snippets}/api.conf;
$2
}
TEXT
}

# Fails without stopping its caller: the site then stays on http.
request_certificate() {
  local email domain
  local -a names=()
  email="$(env_value "$deploy_env" EMAIL)"
  while IFS= read -r domain; do
    if is_ip_address "$domain"; then
      echo "An IP address gets no certificate; the site stays on http."
      return 0
    fi
    names+=(-d "$domain")
  done < <(site_domains)

  log "Requesting the HTTPS certificate"
  certbot certonly --webroot --webroot-path "$acme_dir" \
    --cert-name "$app_id" "${names[@]}" \
    --email "$email" --agree-tos --non-interactive \
    --keep-until-expiring --renew-with-new-domains \
    --deploy-hook "systemctl reload nginx" || return 1
  write_site
}

warn_no_certificate() {
  warn "No certificate yet; the site is on http. Point the domain at this server, then run: ${command_name} ssl"
}

ssl_command() {
  local domain admin api email elsewhere before="" problem=""
  [[ -f "$deploy_env" ]] || die "The app is not installed on this server."
  domain="$(env_value "$deploy_env" DOMAIN)"
  admin="$(env_value "$deploy_env" ADMIN_DOMAIN)"
  api="$(env_value "$deploy_env" API_DOMAIN)"
  email="$(env_value "$deploy_env" EMAIL)"
  elsewhere="$(env_value "$deploy_env" WEBSITE_ELSEWHERE)"
  if (($# == 0)); then
    domain="$(ask "Website domain" "$domain")"
  fi
  while (($#)); do
    (($# >= 2)) || die "$1 needs a value."
    case "$1" in
      --domain) domain="$2" ;;
      --admin-domain) admin="$2" ;;
      --api-domain) api="$2" ;;
      --email) email="$2" ;;
      --website-elsewhere)
        [[ "$2" == "yes" || "$2" == "no" ]] || die "--website-elsewhere is yes or no."
        elsewhere="$2"
        ;;
      *) die "Unknown option: $1" ;;
    esac
    shift 2
  done
  take_lock
  # A site that has HTTPS keeps its domains until the new ones have it too.
  if certificate_covers_site; then
    before="$(mktemp -d)"
    cp -p "$deploy_env" "$backend_env" "$before/"
  fi
  save_domains "$domain" "$admin" "$api" "${elsewhere:-no}"
  set_env_value "$deploy_env" EMAIL "$email"
  if ! write_site; then
    restore_domains "$before"
    die "nginx refused the site configuration."
  fi
  if ! request_certificate; then
    if certificate_covers_site; then
      # It may still name a domain that left, and then never be renewed.
      warn "No new certificate; the present one stays in use until it expires. Run again before that: ${command_name} ssl"
    elif [[ -n "$before" ]]; then
      restore_domains "$before"
      write_site || true
      die "No certificate for these domains, so nothing was changed. Point them at this server, then run the command again."
    else
      problem="yes"
    fi
  fi
  [[ -z "$before" ]] || rm -rf "$before"
  # The API reads its public addresses when it starts.
  systemctl restart "$service_name"
  wait_until_healthy || die "The app does not answer. See: ${command_name} logs api"
  [[ -z "$problem" ]] \
    || die "No certificate. Point the domain at this server, then run: ${command_name} ssl"
  site_status
}

# restore_domains DIRECTORY: the settings ssl_command put aside, if it did.
restore_domains() {
  [[ -n "$1" ]] || return 0
  cp -p "$1/$(basename "$deploy_env")" "$deploy_env"
  cp -p "$1/$(basename "$backend_env")" "$backend_env"
  rm -rf "$1"
}

site_status() {
  local expiry="none, the site is on http"
  if certificate_covers_site; then
    expiry="valid until $(openssl x509 -in "${certificate_dir}/fullchain.pem" -noout -enddate | cut -d= -f2)"
  fi
  echo "Website:        $(env_value "$backend_env" PUBLIC_WEB_ORIGIN)$(website_is_elsewhere && echo ", on another host" || true)"
  echo "Admin Web:      $(env_value "$backend_env" ADMIN_WEB_ORIGIN)/admin/"
  echo "API:            $(env_value "$backend_env" PUBLIC_API_BASE_URL)"
  echo "Certificate:    ${expiry}"
}
