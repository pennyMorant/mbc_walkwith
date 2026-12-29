import type {
  ContentLocale,
  LifePost,
  PublicLifePost
} from "@mbc/api-contracts";

import type { ContentLocalizationService } from "../content-localization/content-localization.service.js";
import type { LifePostRepository } from "./life-post.repository.js";

/** The Life post fields an admin may translate for each content locale. */
export const lifePostLocalizedFields = [
  "title",
  "body",
  "meta",
  "location",
  "ctaLabel"
] as const;

export function toPublicLifePost(post: LifePost): PublicLifePost {
  const { revision: _revision, ...publicPost } = post;
  return publicPost;
}

/**
 * The post as members and guests read it, in [locale]: translated with the
 * revision it was read at, before that admin-only revision is stripped, so
 * a translation of another revision never lands on it.
 */
export async function toLocalizedPublicLifePost(
  localizations: ContentLocalizationService,
  post: LifePost,
  locale: ContentLocale
): Promise<PublicLifePost> {
  return toPublicLifePost(
    await localizations.project(
      "life_post",
      post.id,
      locale,
      post.revision,
      post,
      lifePostLocalizedFields
    )
  );
}

export async function withLifePostReadStates(
  repository: LifePostRepository,
  posts: PublicLifePost[],
  userId?: string
): Promise<PublicLifePost[]> {
  if (!userId || posts.length === 0) {
    return posts;
  }
  const states = await repository.listReadStates(
    userId,
    posts.map((post) => post.id)
  );
  const statesByPostId = new Map(
    states.map((state) => [state.lifePostId, state])
  );
  return posts.map((post) =>
    applyReadState(post, statesByPostId.get(post.id)?.readAt)
  );
}

export async function withLifePostReadState(
  repository: LifePostRepository,
  post: PublicLifePost,
  userId: string
): Promise<PublicLifePost> {
  const [state] = await repository.listReadStates(userId, [post.id]);
  return applyReadState(post, state?.readAt);
}

function applyReadState(post: PublicLifePost, readAt?: string) {
  return {
    ...post,
    isRead: readAt
      ? new Date(readAt).getTime() >= new Date(post.updatedAt).getTime()
      : false,
    readAt: readAt ?? null
  };
}
