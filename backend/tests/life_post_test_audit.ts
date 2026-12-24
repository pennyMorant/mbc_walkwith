import { lifePostCreateAudit } from "../src/modules/life/life_post_audit.js";

/** The audit row of a Life post a test fixture creates without an admin. */
export const createdByTest = (
  post: Parameters<typeof lifePostCreateAudit>[1]
) => lifePostCreateAudit(null, post);
