import type { LifePost, LifePostUpsertRequest } from "@mbc/api-contracts";

import type { LifePostRepository } from "../src/modules/life/life-post.repository.js";
import { lifePostCreateAudit } from "../src/modules/life/life_post_audit.js";
import { newClientRequest } from "./client_request_test_helpers.js";

/** A Life post a test fixture creates without an admin. */
export async function createTestLifePost(
  repository: LifePostRepository,
  input: LifePostUpsertRequest
): Promise<LifePost> {
  const { value } = await repository.create(
    input,
    newClientRequest(),
    () => undefined,
    (post) => lifePostCreateAudit(null, post)
  );
  return value;
}
