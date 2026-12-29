import type { LifePost } from "@mbc/api-contracts";

/** An event anyone may see on the website. */
export function isPublicEvent(post: LifePost) {
  return (
    post.type === "event" &&
    post.visibility === "public" &&
    post.status === "published"
  );
}
