import { publicLandingQuerySchema } from "@mbc/api-contracts";
import type { FastifyInstance } from "fastify";

import { ok } from "../../shared/http/api-response.js";
import { parseRequest } from "../../shared/http/request_validation.js";
import type { ContentLocalizationService } from "../content-localization/content-localization.service.js";
import type { GivingCheckoutService } from "../giving/giving_checkout.service.js";
import type { LifePostService } from "../life/life-post.service.js";
import type { MediaService } from "../media/media.service.js";
import type { SettingsService } from "../settings/settings.service.js";
import { listUpcomingPublicEvents } from "./public_events.js";
import { getPublicLandingContent } from "./public_landing_content.js";
import {
  getPublicAppDownloads,
  getPublicSocialAccounts
} from "./public_site_links.js";

export async function registerPublicLandingRoutes(
  app: FastifyInstance,
  settingsService: SettingsService,
  lifePostService: LifePostService,
  contentLocalizationService: ContentLocalizationService,
  mediaService: MediaService,
  giving: Pick<GivingCheckoutService, "isOpen">
) {
  app.get("/v1/public/landing", async (request) => {
    const query = parseRequest(publicLandingQuerySchema, request.query);
    const [events, givingOpen, appDownloads, social] = await Promise.all([
      listUpcomingPublicEvents(
        lifePostService,
        contentLocalizationService,
        query.locale
      ),
      giving.isOpen(),
      getPublicAppDownloads(settingsService),
      getPublicSocialAccounts(settingsService)
    ]);
    const content = await getPublicLandingContent(
      settingsService,
      mediaService,
      query.locale,
      events
    );
    return ok({ ...content, givingOpen, appDownloads, social });
  });
}
