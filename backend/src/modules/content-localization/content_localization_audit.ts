import type {
  ContentLocalizationUpsert,
  LocalizedResourceType
} from "@mbc/api-contracts";

import type { AuditLogInput } from "../audit/audit.repository.js";

/**
 * The audit row for a translation an admin wrote (`source` "admin") or had
 * generated ("ai"); written in its transaction. It names the translated fields, never their text.
 */
export function contentLocalizationUpdateAudit(
  actorAdminUserId: string,
  resourceType: LocalizedResourceType,
  resourceId: string,
  input: ContentLocalizationUpsert
): AuditLogInput {
  return {
    actorUserId: actorAdminUserId,
    action: "content_localization.update",
    resourceType,
    resourceId,
    afterJson: {
      locale: input.locale,
      sourceVersion: input.sourceVersion,
      source: input.source,
      fields: Object.keys(input.fields)
    }
  };
}
