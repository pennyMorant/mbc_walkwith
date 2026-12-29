/** The website's address without a path; `PUBLIC_WEB_ORIGIN` may list several. */
export function publicSiteOrigin(publicWebOrigin: string) {
  return publicWebOrigin.split(",")[0]!.trim().replace(/\/+$/, "");
}
