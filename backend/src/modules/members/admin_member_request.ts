import type { MemberCreateRequest } from "@mbc/api-contracts";

import {
  clientRequest,
  type ClientRequest
} from "../../shared/idempotency/client_request.js";
import type { MemberCreateInput } from "./member.repository.js";

/**
 * An admin's member create split into the member it asks for and its client
 * request: the submission's id with the hash of that member, normalized the
 * way the create stores it (email lower-cased, absent values as null).
 */
export function adminMemberCreateRequest(input: MemberCreateRequest): {
  member: MemberCreateInput;
  clientRequest: ClientRequest;
} {
  const { clientRequestId, ...member } = input;
  return {
    member,
    clientRequest: clientRequest(clientRequestId, {
      email: member.email.trim().toLowerCase(),
      displayName: member.displayName,
      phone: member.phone ?? null,
      address: member.address ?? null,
      faithStartYear: member.faithStartYear ?? null,
      baptizedYear: member.baptizedYear ?? null,
      joinedChurchAt: member.joinedChurchAt ?? null,
      emergencyContactName: member.emergencyContactName ?? null,
      emergencyContactPhone: member.emergencyContactPhone ?? null,
      status: member.status,
      roles: member.roles,
      appLocale: member.appLocale,
      fellowshipGroupId: member.fellowshipGroupId ?? null,
      notificationSettings: member.notificationSettings
    })
  };
}
