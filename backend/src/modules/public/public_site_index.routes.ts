import type { FastifyInstance } from "fastify";

import type { EventRecapService } from "../event-recaps/event_recap.service.js";
import type { GivingCheckoutService } from "../giving/giving_checkout.service.js";
import type { LifePostService } from "../life/life-post.service.js";
import { listUpcomingPublicEventPosts } from "./public_events.js";
import { publicSiteOrigin } from "./public_site_origin.js";

// Four pages of fifty: the older ones stay reachable from the events page.
const recapPages = 4;

/**
 * What search engines ask a site for. nginx serves them as `/robots.txt` and
 * `/sitemap.xml` (docs/surfaces/public_web.md §4).
 */
export async function registerPublicSiteIndexRoutes(
  app: FastifyInstance,
  dependencies: {
    checkout: GivingCheckoutService;
    lifePosts: LifePostService;
    /** May list several origins, separated by commas; the first is the site. */
    publicWebOrigin: string;
    recaps: EventRecapService;
  }
) {
  const { checkout, lifePosts, recaps } = dependencies;
  const origin = publicSiteOrigin(dependencies.publicWebOrigin);

  // The API stays allowed: a search engine that opens a page reads its
  // content from `/v1/public/`.
  app.get("/v1/public/robots", async (_request, reply) => {
    reply.type("text/plain; charset=utf-8");
    return [
      "User-agent: *",
      "Disallow: /admin/",
      "Disallow: /v1/admin/",
      "",
      `Sitemap: ${origin}/sitemap.xml`,
      ""
    ].join("\n");
  });

  app.get("/v1/public/sitemap", async (_request, reply) => {
    const [upcoming, past, givingOpen] = await Promise.all([
      listUpcomingPublicEventPosts(lifePosts),
      recapEventIds(recaps),
      checkout.isOpen()
    ]);
    const events = new Set([...upcoming.map((post) => post.id), ...past]);
    const paths = [
      "/",
      "/events",
      "/app",
      "/privacy",
      "/terms",
      ...(givingOpen ? ["/give"] : []),
      ...[...events].map((id) => `/events/${encodeURIComponent(id)}`)
    ];
    reply.type("application/xml; charset=utf-8");
    return [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      ...paths.map((path) => `  <url><loc>${escapeXml(origin + path)}</loc></url>`),
      "</urlset>",
      ""
    ].join("\n");
  });
}

async function recapEventIds(recaps: EventRecapService) {
  const ids: string[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < recapPages; page += 1) {
    const { items, nextCursor } = await recaps.listPublished({
      limit: 50,
      ...(cursor ? { cursor } : {})
    });
    ids.push(...items.map(({ post }) => post.id));
    cursor = nextCursor;
    if (!cursor) break;
  }
  return ids;
}

function escapeXml(text: string) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}
