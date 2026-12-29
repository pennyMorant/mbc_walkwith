import type {
  LifePost,
  PublicEvent,
  PublicEventRecap,
  PublicLandingEvent,
  SupportedLocale
} from "@mbc/api-contracts";

import { excerpt } from "../../shared/text/cut_text.js";
import { markdownText } from "../../shared/text/markdown_text.js";
import type { ContentLocalizationService } from "../content-localization/content-localization.service.js";
import type { LifePostService } from "../life/life-post.service.js";
import { lifePostLocalizedFields } from "../life/life_post_read_projection.js";
import { isPublicEvent } from "../life/public_event_post.js";

/** The public, published events that have not ended, soonest first. */
export async function listUpcomingPublicEvents(
  lifePosts: LifePostService,
  localizations: ContentLocalizationService,
  locale: SupportedLocale
): Promise<PublicLandingEvent[]> {
  const items = await listUpcomingPublicEventPosts(lifePosts);
  const posts = await Promise.all(
    items.map((post) => localizedEventPost(localizations, post, locale))
  );
  return posts.map(eventCard);
}

export async function listUpcomingPublicEventPosts(lifePosts: LifePostService) {
  const { items } = await lifePosts.list({
    limit: 100,
    type: "event",
    sort: "starts_at_asc",
    from: new Date().toISOString(),
    visibility: "public",
    status: "published"
  });
  return items;
}

/** The post of a public event, also one that has ended: its link stays good. */
export async function findPublicEventPost(
  lifePosts: LifePostService,
  id: string
): Promise<LifePost | null> {
  const post = await lifePosts.getById(id);
  return post && isPublicEvent(post) ? post : null;
}

/** An event as the website shows it, in [locale]. */
export async function publicEvent(
  localizations: ContentLocalizationService,
  source: LifePost,
  locale: SupportedLocale,
  recap: PublicEventRecap | null
): Promise<PublicEvent> {
  const post = await localizedEventPost(localizations, source, locale);
  return {
    ...eventCard(post),
    body: post.body,
    recap,
    registrationEnabled: post.registrationEnabled,
    registrationDeadline: post.registrationDeadline
  };
}

export function localizedEventPost(
  localizations: ContentLocalizationService,
  post: LifePost,
  locale: SupportedLocale
) {
  return localizations.project(
    "life_post",
    post.id,
    locale,
    post.revision,
    post,
    lifePostLocalizedFields
  );
}

function eventCard(post: LifePost): PublicLandingEvent {
  return {
    id: post.id,
    title: post.title,
    summary: excerpt(markdownText(post.meta.trim() || post.body), 180),
    startsAt: post.startsAt,
    endsAt: post.endsAt,
    location: post.location,
    imageUrl: post.imageUrl,
    ctaLabel: post.ctaLabel,
    ctaUrl: post.ctaUrl,
    sort: post.sort
  };
}
