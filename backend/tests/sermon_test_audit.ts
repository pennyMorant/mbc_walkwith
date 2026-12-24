import type { Sermon } from "@mbc/api-contracts";
import { randomUUID } from "node:crypto";

import type { AuditLogBuilder } from "../src/modules/audit/audit.repository.js";
import type {
  SermonDraftInput,
  SermonRepository
} from "../src/modules/sermons/sermon.repository.js";
import { clientRequest } from "../src/shared/idempotency/client_request.js";

/**
 * The audit row a test records with a sermon change it makes through the
 * repository directly: every repository change records one.
 */
export const testSermonAudit: AuditLogBuilder<Sermon> = (sermon) => ({
  actorUserId: null,
  action: "sermon.test_change",
  resourceType: "sermon",
  resourceId: sermon.id
});

/**
 * A draft a test creates through the repository directly, as a new admin
 * submission, audited with testSermonAudit.
 */
export async function createTestDraft(
  repository: SermonRepository,
  input: SermonDraftInput
): Promise<Sermon> {
  const created = await repository.createDraft(
    input,
    clientRequest(randomUUID(), input),
    testSermonAudit
  );
  return created.value;
}
