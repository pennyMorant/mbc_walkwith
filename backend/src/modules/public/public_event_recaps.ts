import type {
  LifePost,
  MediaAsset,
  PublicEventRecap,
  PublicEventRecapCard,
  PublicEventRecapListQuery,
  PublicEventRecapListResponse,
  SupportedLocale
} from "@mbc/api-contracts";
import { youtubeVideoId } from "@mbc/api-contracts";

import { excerpt } from "../../shared/text/cut_text.js";
import { markdownText } from "../../shared/text/markdown_text.js";
import type { ContentLocalizationService } from "../content-localization/content-localization.service.js";
import type { EventRecapRecord } from "../event-recaps/event_recap.repository.js";
import type { EventRecapService } from "../event-recaps/event_recap.service.js";
import type { MediaService } from "../media/media.service.js";
import { localizedEventPost } from "./public_events.js";

type Dependencies = {
  localizations: ContentLocalizationService;
  media: MediaService;
  recaps: EventRecapService;
};

/** The recap on a public event's page, in [locale]; null without one. */
export async function publicEventRecap(
  { localizations, media, recaps }: Dependencies,
  post: LifePost,
  locale: SupportedLocale
): Promise<PublicEventRecap | null> {
  const recap = await recaps.findPublished(post.id);
  if (!recap) return null;
  const [body, assets] = await Promise.all([
    localizedBody(localizations, recap, locale),
    media.findPublicByIds(recap.photos.map((photo) => photo.mediaId))
  ]);
  return {
    body,
    summary: summaryOf(body),
    coverUrl: coverOf(recap, assets)?.url ?? null,
    // A photo the media library restricted since is left out.
    photos: recap.photos.flatMap(({ mediaId, caption }) => {
      const asset = assets.get(mediaId);
      return asset?.url
        ? [
            {
              id: mediaId,
              url: asset.url,
              previewUrl: asset.previewUrl ?? asset.url,
              caption
            }
          ]
        : [];
    }),
    youtubeVideoId: recap.videoUrl && youtubeVideoId(recap.videoUrl),
    albumUrl: recap.albumUrl
  };
}

/** The past events with a recap, latest first. */
export async function listPublicEventRecaps(
  { localizations, media, recaps }: Dependencies,
  query: PublicEventRecapListQuery,
  locale: SupportedLocale
): Promise<PublicEventRecapListResponse> {
  const page = await recaps.listPublished(query);
  const assets = await media.findPublicByIds([
    ...new Set(
      page.items.flatMap(({ recap }) =>
        recap.photos.map((photo) => photo.mediaId)
      )
    )
  ]);
  const items = await Promise.all(
    page.items.map(async ({ post, recap, happenedAt }) => {
      const [event, body] = await Promise.all([
        localizedEventPost(localizations, post, locale),
        localizedBody(localizations, recap, locale)
      ]);
      const cover = coverOf(recap, assets);
      return {
        id: post.id,
        title: event.title,
        summary: summaryOf(body),
        happenedAt,
        location: event.location,
        imageUrl: cover?.previewUrl ?? cover?.url ?? post.imageUrl,
        photoCount: recap.photos.filter((photo) => assets.has(photo.mediaId))
          .length
      } satisfies PublicEventRecapCard;
    })
  );
  return { items, nextCursor: page.nextCursor };
}

async function localizedBody(
  localizations: ContentLocalizationService,
  recap: EventRecapRecord,
  locale: SupportedLocale
) {
  const { body } = await localizations.project(
    "event_recap",
    recap.id,
    locale,
    recap.textVersion,
    { body: recap.body },
    ["body"]
  );
  return body;
}

/** The chosen cover, or the first photo that may be shown. */
function coverOf(recap: EventRecapRecord, assets: Map<string, MediaAsset>) {
  return [recap.coverMediaId, ...recap.photos.map((photo) => photo.mediaId)]
    .map((mediaId) => (mediaId ? assets.get(mediaId) : undefined))
    .find((asset) => asset !== undefined);
}

function summaryOf(body: string) {
  return excerpt(markdownText(body), 180);
}
