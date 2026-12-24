import type {
  EventCheckInCode,
  EventRegistration,
  EventRegistrationCheckInMethod,
  EventRegistrationListQuery,
  EventRegistrationMemberUpdateRequest,
  EventRegistrationRequest,
  EventRegistrationUpdateRequest,
  LifePost,
  MemberEventRegistrationListQuery
} from "@mbc/api-contracts";

import type { ClientRequest } from "../../shared/idempotency/client_request.js";
import type { AuditLogWriter } from "../audit/audit.repository.js";
import type { MemberEventRegistrationPage } from "./member_event_registration_page.js";

export interface EventRegistrationStore {
  getById(id: string): Promise<LifePost | null>;
  listRegistrations(
    lifePostId: string,
    query: EventRegistrationListQuery
  ): Promise<EventRegistrationPage>;
  listAllRegistrations(lifePostId: string): Promise<EventRegistration[]>;
  getRegistrationById(
    lifePostId: string,
    registrationId: string
  ): Promise<EventRegistration | null>;
  getActiveRegistrationForUser(
    lifePostId: string,
    userId: string
  ): Promise<EventRegistration | null>;
  /**
   * The registration an admin's request [clientRequestId] created for the
   * event, with that request's hash; null when no request with that id did.
   */
  getRegistrationByClientRequest(
    lifePostId: string,
    clientRequestId: string
  ): Promise<ClientRequestRegistration | null>;
  countActiveRegistrationPartySize(lifePostId: string): Promise<number>;
  createRegistration(
    input: EventRegistrationCreateInput
  ): Promise<EventRegistration>;
  cancelRegistration(
    lifePostId: string,
    userId: string
  ): Promise<EventRegistration | null>;
  updateRegistrationForUser(
    lifePostId: string,
    userId: string,
    input: EventRegistrationMemberUpdateRequest
  ): Promise<EventRegistration | null>;
  checkInRegistrationForUser(
    lifePostId: string,
    userId: string,
    input: EventRegistrationAttendanceInput
  ): Promise<EventRegistration | null>;
  getActiveCheckInCode(lifePostId: string): Promise<EventCheckInCode | null>;
  createCheckInCode(
    input: EventCheckInCodeCreateInput
  ): Promise<EventCheckInCode>;
  disableActiveCheckInCodes(lifePostId: string): Promise<void>;
  getCheckInCodeByValue(value: string): Promise<EventCheckInCode | null>;
  updateRegistration(
    lifePostId: string,
    registrationId: string,
    input: EventRegistrationAdminUpdateInput
  ): Promise<EventRegistration | null>;
}

export interface EventRegistrationRepository extends EventRegistrationStore {
  /**
   * A page of the member's active registrations (confirmed, checked in) on
   * posts members read (published, public or members-only), in the order of
   * `memberEventRegistrationSortAt`, newest first.
   */
  listActiveRegistrationsForUser(
    userId: string,
    query: MemberEventRegistrationListQuery
  ): Promise<MemberEventRegistrationPage>;
  /**
   * Runs operation in one transaction that holds the event's lock. The store
   * and the audit writer both belong to that transaction: an audit row commits
   * or rolls back with the registration change it describes.
   */
  withEventRegistrationLock<T>(
    lifePostId: string,
    operation: EventRegistrationLockOperation<T>
  ): Promise<T>;
}

export type EventRegistrationLockOperation<T> = (
  store: EventRegistrationStore,
  audit: AuditLogWriter
) => Promise<T>;

export type EventRegistrationPage = {
  items: EventRegistration[];
  total: number;
};

export type EventRegistrationCreateInput = Omit<
  EventRegistrationRequest,
  "attendeeName" | "attendeeEmail"
> & {
  lifePostId: string;
  userId: string | null;
  attendeeName: string;
  attendeeEmail: string | null;
  /** The admin request that creates it; none for a member's registration. */
  clientRequest?: EventRegistrationClientRequest;
};

/**
 * An admin's offline registration request: its id, unique per event, and the
 * hash of the details it asked for.
 */
export type EventRegistrationClientRequest = ClientRequest;

export type ClientRequestRegistration = {
  registration: EventRegistration;
  requestHash: string;
};

export type EventRegistrationAttendanceInput = {
  checkedInAt: string;
  checkInMethod: EventRegistrationCheckInMethod;
  checkedInByAdminUserId: string | null;
};

export type EventCheckInCodeCreateInput = {
  lifePostId: string;
  qrPayload: string;
  shortCode: string;
  expiresAt: string | null;
  createdByAdminUserId: string | null;
};

export type EventRegistrationAdminUpdateInput =
  EventRegistrationUpdateRequest & {
    checkedInAt?: string | null;
    checkInMethod?: EventRegistrationCheckInMethod | null;
    checkedInByAdminUserId?: string | null;
  };
