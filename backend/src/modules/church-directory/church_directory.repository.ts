import type {
  DirectoryAccount,
  DirectoryHouseholdContent,
  DirectoryImportResult,
  DirectoryPerson,
  MyDirectoryPrivacyRequest
} from "@mbc/api-contracts";

import type {
  ClientRequest,
  ClientRequestResult
} from "../../shared/idempotency/client_request.js";
import type { AuditLogInput } from "../audit/audit.repository.js";

export type DirectoryPersonRecord = Omit<DirectoryPerson, "suggestedAccount">;

export type DirectoryHouseholdRecord = {
  id: string;
  city: string;
  photoId: string | null;
  people: DirectoryPersonRecord[];
  revision: number;
  updatedAt: string;
};

export type DirectoryPhotoOwner = {
  householdId: string;
  /** Null for the family's photo. */
  personId: string | null;
};

export type DirectoryPhotoRecord = DirectoryPhotoOwner & {
  id: string;
  storageKey: string;
  mimeType: string;
};

/** A stored photo whose object nothing refers to any more. */
export type LeftPhoto = Pick<DirectoryPhotoRecord, "id" | "storageKey">;

/** The row of a change, from what was there before it and after it. */
export type DirectoryAudit = (
  before: DirectoryHouseholdRecord | null,
  after: DirectoryHouseholdRecord | null
) => AuditLogInput;

export type DirectoryLinkResult =
  | "saved"
  | "person_missing"
  | "person_is_child"
  | "account_missing"
  | "account_taken";

/**
 * The church's own directory. Each change commits with its audit row, and a
 * photo it leaves behind with the task that deletes the stored object.
 */
export interface ChurchDirectoryRepository {
  list(): Promise<DirectoryHouseholdRecord[]>;
  /** The accounts whose owner proved one of these emails, by that email. */
  accountsByProvedEmail(
    emails: string[]
  ): Promise<Map<string, DirectoryAccount>>;
  /**
   * Applied only at expectedRevision (0 for a new household) and only to
   * people the household has; otherwise it changes nothing and returns null.
   */
  save(
    householdId: string,
    content: DirectoryHouseholdContent,
    expectedRevision: number,
    audit: DirectoryAudit
  ): Promise<LeftPhoto[] | null>;
  /** As save; also null for a household that is not there. */
  remove(
    householdId: string,
    expectedRevision: number,
    audit: DirectoryAudit
  ): Promise<LeftPhoto[] | null>;
  /** Adds them all, or returns what the import with this id added before. */
  importHouseholds(
    request: ClientRequest,
    households: DirectoryHouseholdContent[],
    audit: (result: DirectoryImportResult) => AuditLogInput
  ): Promise<ClientRequestResult<DirectoryImportResult>>;
  findPhoto(photoId: string): Promise<DirectoryPhotoRecord | null>;
  /**
   * Binds the stored object in place of the owner's earlier photo. Null when
   * there is no such household, or no such adult in it.
   */
  savePhoto(
    photo: DirectoryPhotoRecord,
    cleanupTaskId: string,
    audit: DirectoryAudit
  ): Promise<LeftPhoto[] | null>;
  removePhoto(
    owner: DirectoryPhotoOwner,
    audit: DirectoryAudit
  ): Promise<LeftPhoto[]>;
  /** Links the person to a member's account, or ends the link with null. */
  link(
    personId: string,
    memberId: string | null,
    audit: DirectoryAudit
  ): Promise<DirectoryLinkResult>;
  /** The member's own choices; false when no person is linked to them. */
  savePrivacy(
    memberId: string,
    choices: MyDirectoryPrivacyRequest,
    audit: DirectoryAudit
  ): Promise<boolean>;
}
