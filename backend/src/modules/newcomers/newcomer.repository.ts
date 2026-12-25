import type {
  NewcomerFollowUp,
  NewcomerListQuery,
  NewcomerProfile,
  NewcomerUpdateRequest
} from "@mbc/api-contracts";

import type {
  ClientRequest,
  ClientRequestResult
} from "../../shared/idempotency/client_request.js";
import type { ListPage } from "../../shared/pagination/list_cursor.js";
import type {
  AuditLogBuilder,
  AuditLogInput
} from "../audit/audit.repository.js";
import type { NewcomerFollowUpCreateRecord } from "./newcomer_client_request.js";

export interface NewcomerRepository {
  list(query: NewcomerListQuery): Promise<ListPage<NewcomerProfile>>;
  getById(id: string): Promise<NewcomerProfile | null>;
  // Records the row audit builds in the create's transaction. First looks,
  // under a lock on the submission id, for the profile an earlier
  // submission with that id made, and returns it with that submission's
  // hash, writing and auditing nothing: two at once make one profile.
  create(
    input: NewcomerCreateRecord,
    audit: AuditLogBuilder<NewcomerProfile>
  ): Promise<ClientRequestResult<NewcomerProfile>>;
  // Records the row audit builds from the profile as the update found it,
  // locked, and as it left it. An unknown profile changes and audits nothing.
  update(
    id: string,
    input: NewcomerUpdateRequest,
    audit: AuditLogBuilder<NewcomerUpdateAttempt>
  ): Promise<NewcomerProfile | null>;
  listFollowUps(newcomerId: string): Promise<NewcomerFollowUp[]>;
  // Saves the follow-up, moves the profile to the status nextStatus gives
  // for its current one (null keeps it) and records the audit rows, all in one
  // transaction with the profile locked. Null when the profile is unknown.
  // First looks for the follow-up an earlier submission with the id added to
  // the profile, as create does, and returns that, moving nobody.
  createFollowUp(
    input: NewcomerFollowUpCreateRecord,
    nextStatus: (current: NewcomerStatus) => NewcomerStatus | null,
    audit: (attempt: NewcomerFollowUpAttempt) => AuditLogInput[]
  ): Promise<ClientRequestResult<NewcomerFollowUp> | null>;
}

export type NewcomerStatus = NewcomerProfile["status"];

/** A profile before and after an update. */
export type NewcomerUpdateAttempt = {
  before: NewcomerProfile;
  after: NewcomerProfile;
};

/** A follow-up, and its newcomer before and after it was saved. */
export type NewcomerFollowUpAttempt = NewcomerUpdateAttempt & {
  followUp: NewcomerFollowUp;
};

/**
 * A guest's newcomer form as it is stored, trimmed, with its submission id
 * and the hash of what it asks for.
 */
export type NewcomerCreateRecord = {
  externalUserId: string | null;
  displayName: string;
  email: string | null;
  phone: string | null;
  preferredLanguage: string;
  source: string;
  interest: string;
  clientRequest: ClientRequest;
};
