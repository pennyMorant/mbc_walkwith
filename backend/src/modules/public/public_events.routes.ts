import {
  type LifePost,
  publicEventRecapListQuerySchema,
  publicLandingQuerySchema,
  type SupportedLocale,
  supportedLocaleFromTag
} from "@mbc/api-contracts";
import type { FastifyInstance } from "fastify";
import { z } from "zod";

import { ok } from "../../shared/http/api-response.js";
import { parseRequest } from "../../shared/http/request_validation.js";
import type { ContentLocalizationService } from "../content-localization/content-localization.service.js";
import type { EventRecapService } from "../event-recaps/event_recap.service.js";
import { lifePostNotFound } from "../life/life-post-errors.js";
import type { LifePostService } from "../life/life-post.service.js";
import type { MediaService } from "../media/media.service.js";
import { readChurchName } from "../settings/church_name.js";
import { readChurchTimeZone } from "../settings/church_time_zone.js";
import type { SettingsService } from "../settings/settings.service.js";
import { listPublicEventRecaps, publicEventRecap } from "./public_event_recaps.js";
import { publicEventShareTags } from "./public_event_share_tags.js";
import {
  findPublicEventPost,
  listUpcomingPublicEvents,
  publicEvent
} from "./public_events.js";
import { publicSiteOrigin } from "./public_site_origin.js";

const eventParamsSchema = z.object({ eventId: z.string().trim().min(1) });

/** The website's event pages: read only, visitors register nowhere here. */
export async function registerPublicEventRoutes(
  app: FastifyInstance,
  dependencies: {
    lifePosts: LifePostService;
    localizations: ContentLocalizationService;
    media: MediaService;
    /** May list several origins, separated by commas; links use the first. */
    publicWebOrigin: string;
    recaps: EventRecapService;
    settings: SettingsService;
  }
) {
  const { lifePosts, localizations, settings } = dependencies;
  const eventWithRecap = async (post: LifePost, locale: SupportedLocale) =>
    publicEvent(
      localizations,
      post,
      locale,
      await publicEventRecap(dependencies, post, locale)
    );
  const origin = publicSiteOrigin(dependencies.publicWebOrigin);

  app.get("/v1/public/events", async (request) => {
    const { locale } = parseRequest(publicLandingQuerySchema, request.query);
    return ok({
      items: await listUpcomingPublicEvents(lifePosts, localizations, locale)
    });
  });

  app.get("/v1/public/event-recaps", async (request) => {
    const { locale } = parseRequest(publicLandingQuerySchema, request.query);
    const query = parseRequest(publicEventRecapListQuerySchema, request.query);
    return ok(await listPublicEventRecaps(dependencies, query, locale));
  });

  app.get("/v1/public/events/:eventId", async (request) => {
    const { eventId } = parseRequest(eventParamsSchema, request.params);
    const { locale } = parseRequest(publicLandingQuerySchema, request.query);
    const post = await findPublicEventPost(lifePosts, eventId);
    if (!post) {
      throw lifePostNotFound(eventId);
    }
    return ok(await eventWithRecap(post, locale));
  });

  // In the language the event was written in: who opens the link is not
  // known yet. Empty for an event that is not public, so the page keeps its
  // own tags.
  app.get("/v1/public/events/:eventId/share-tags", async (request, reply) => {
    const { eventId } = parseRequest(eventParamsSchema, request.params);
    reply.type("text/html; charset=utf-8");
    const post = await findPublicEventPost(lifePosts, eventId);
    if (!post) {
      return "";
    }
    const locale = supportedLocaleFromTag(post.sourceLocale) ?? "en";
    const [event, churchName, timeZone] = await Promise.all([
      eventWithRecap(post, locale),
      readChurchName(settings),
      readChurchTimeZone(settings)
    ]);
    return publicEventShareTags({
      churchName,
      event,
      locale,
      origin,
      timeZone
    });
  });
}
