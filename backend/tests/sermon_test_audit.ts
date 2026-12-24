import type { Sermon } from "@mbc/api-contracts";

import type { AuditLogBuilder } from "../src/modules/audit/audit.repository.js";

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
