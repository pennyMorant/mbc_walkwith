import type {
  EventRegistration,
  EventRegistrationAdminCreateRequest,
  EventRegistrationListQuery,
  EventRegistrationMemberUpdateRequest,
  EventRegistrationRequest,
  EventRegistrationUpdateRequest,
  LifePost
} from "@mbc/api-contracts";

import {
  adminRegistrationClientRequest,
  adminRegistrationDetails
} from "./admin_registration_request.js";
import {
  adminRegistrationRequestConflict,
  checkInNotAllowed,
  eventCapacityFull,
  eventNotFound,
  eventNotOpen,
  eventPartySizeInvalid,
  eventPartySizeInvalidForMember,
  memberRegistrationAlreadyActive,
  registrationAlreadyExists,
  registrationNotFound
} from "./event_registration_errors.js";
import {
  adminRegistrationCreateAudit,
  adminRegistrationUpdateAudit,
  memberRegistrationAudit
} from "./event_registration_audit.js";
import { eventRegistrationsToCsv } from "./event_registration_csv.js";
import {
  eventRegistrationAttendancePatch,
  withEventRegistrationSummary
} from "./event_registration_summary.js";
import type { EventRegistrationRepository } from "./event_registration.repository.js";

/**
 * Member intents and admin changes write their audit row inside the
 * registration lock, so the change and its audit commit or roll back
 * together: a retry after a failed audit finds nothing done, makes the change
 * again and audits it. A repeated member intent that changes nothing (a retry
 * after a lost answer, a second tap) writes no audit.
 *
 * The answer to a member intent is the post as the intent left it: its
 * registration summary is built inside the lock from the registration the
 * intent committed (none after a cancel), from the post the intent was
 * checked against, with that post's revision (LifePostService presents it
 * for the member in the request's locale). A change committed right after
 * it, such as an admin hiding the post, shows on the next read; it cannot
 * turn the answer into "nothing" after the member's change committed.
 */
export class LifeEventRegistrationService {
  constructor(private readonly repository: EventRegistrationRepository) {}

  async listRegistrations(
    lifePostId: string,
    query: EventRegistrationListQuery
  ) {
    const page = await this.repository.listRegistrations(lifePostId, query);
    return {
      ...page,
      limit: query.limit,
      offset: query.offset
    };
  }

  async registerForEvent(
    lifePostId: string,
    user: {
      id: string;
      displayName: string;
      email: string;
    },
    input: EventRegistrationRequest
  ): Promise<LifePost> {
    return this.repository.withEventRegistrationLock(
      lifePostId,
      async (store, audit) => {
        const post = await store.getById(lifePostId);
        if (!post || post.status !== "published") {
          throw eventNotFound(lifePostId);
        }
        if (!["public", "members"].includes(post.visibility)) {
          throw eventNotFound(lifePostId);
        }
        const partySize = input.partySize;
        const note = input.note?.trim() ?? "";
        // Registering is idempotent: the same intent again (a retry after a
        // lost answer, a second tap) returns the member's active registration
        // unchanged, even once the deadline has passed, the maximum was
        // lowered or the event filled up. A different party size or note is
        // not that intent: only the member update action changes it.
        const existing = await store.getActiveRegistrationForUser(
          lifePostId,
          user.id
        );
        if (existing) {
          if (existing.partySize !== partySize || existing.note !== note) {
            throw registrationAlreadyExists(lifePostId, existing.id);
          }
          return withEventRegistrationSummary(store, post, existing);
        }
        if (!post.registrationEnabled) {
          throw eventNotOpen(
            "Registration is not enabled for this event.",
            lifePostId
          );
        }
        if (
          post.registrationDeadline &&
          new Date(post.registrationDeadline) <= new Date()
        ) {
          throw eventNotOpen("Registration deadline has passed.", lifePostId);
        }
        if (partySize > post.registrationMaxPartySize) {
          throw eventPartySizeInvalidForMember(
            lifePostId,
            post.registrationMaxPartySize
          );
        }
        const registeredCount =
          await store.countActiveRegistrationPartySize(lifePostId);
        if (
          post.registrationCapacity !== null &&
          registeredCount + partySize > post.registrationCapacity
        ) {
          throw eventCapacityFull(lifePostId, {
            capacity: post.registrationCapacity,
            registeredCount,
            requestedPartySize: partySize
          });
        }
        const registration = await store.createRegistration({
          lifePostId,
          userId: user.id,
          attendeeName: input.attendeeName?.trim() || user.displayName,
          attendeeEmail: input.attendeeEmail?.trim() || user.email || null,
          partySize,
          note
        });
        await audit.record(
          memberRegistrationAudit(
            "life_post.registration.member_register",
            user.id,
            registration
          )
        );
        return withEventRegistrationSummary(store, post, registration);
      }
    );
  }

  /**
   * Creates an offline registration an admin entered. Its clientRequestId
   * makes it idempotent: the same request again (a retry after a lost
   * answer, a second click) returns the registration the first one created,
   * as it is now, without checking the event again, writing or auditing; so
   * the retry succeeds even once that registration filled the event. The
   * same id with other details is refused with idempotency_conflict.
   */
  async createRegistrationForAdmin(
    lifePostId: string,
    input: EventRegistrationAdminCreateRequest,
    actorAdminUserId: string | null
  ) {
    const details = adminRegistrationDetails(input);
    const clientRequest = adminRegistrationClientRequest(
      input.clientRequestId,
      details
    );
    return this.repository.withEventRegistrationLock(
      lifePostId,
      async (store, audit) => {
        const post = await store.getById(lifePostId);
        if (!post) {
          throw eventNotFound(lifePostId);
        }
        const earlier = await store.getRegistrationByClientRequest(
          lifePostId,
          clientRequest.id
        );
        if (earlier) {
          if (earlier.requestHash !== clientRequest.requestHash) {
            throw adminRegistrationRequestConflict(
              lifePostId,
              earlier.registration.id
            );
          }
          return earlier.registration;
        }
        if (!post.registrationEnabled) {
          throw eventNotOpen(
            "Registration is not enabled for this event.",
            lifePostId
          );
        }
        if (details.partySize > post.registrationMaxPartySize) {
          throw eventPartySizeInvalid(
            lifePostId,
            post.registrationMaxPartySize
          );
        }
        const registeredCount =
          await store.countActiveRegistrationPartySize(lifePostId);
        if (
          post.registrationCapacity !== null &&
          registeredCount + details.partySize > post.registrationCapacity
        ) {
          throw eventCapacityFull(lifePostId, {
            capacity: post.registrationCapacity,
            registeredCount,
            requestedPartySize: details.partySize
          });
        }
        const registration = await store.createRegistration({
          lifePostId,
          userId: null,
          ...details,
          clientRequest
        });
        await audit.record(
          adminRegistrationCreateAudit(actorAdminUserId, registration)
        );
        return registration;
      }
    );
  }

  /**
   * Cancels the member's active registration. Cancelling is idempotent: when
   * they have none (a retry after a lost answer) the answer is the current
   * state, not an error.
   */
  async cancelEventRegistration(
    lifePostId: string,
    userId: string
  ): Promise<LifePost> {
    return this.repository.withEventRegistrationLock(
      lifePostId,
      async (store, audit) => {
        const post = await store.getById(lifePostId);
        if (
          !post ||
          post.status !== "published" ||
          !["public", "members"].includes(post.visibility)
        ) {
          throw eventNotFound(lifePostId);
        }
        const existing = await store.getActiveRegistrationForUser(
          lifePostId,
          userId
        );
        if (!existing) {
          return withEventRegistrationSummary(store, post, null);
        }
        if (!post.registrationEnabled || !post.registrationAllowCancellation) {
          throw eventNotOpen(
            "Registration cancellation is not allowed.",
            lifePostId
          );
        }
        if (existing.status !== "confirmed") {
          throw checkInNotAllowed(lifePostId, existing.id);
        }
        const registration = await store.cancelRegistration(lifePostId, userId);
        if (!registration) {
          throw registrationNotFound(lifePostId);
        }
        await audit.record(
          memberRegistrationAudit(
            "life_post.registration.member_cancel",
            userId,
            registration
          )
        );
        return withEventRegistrationSummary(store, post, null);
      }
    );
  }

  async updateEventRegistrationForMember(
    lifePostId: string,
    userId: string,
    input: EventRegistrationMemberUpdateRequest
  ): Promise<LifePost> {
    return this.repository.withEventRegistrationLock(
      lifePostId,
      async (store, audit) => {
        const post = await store.getById(lifePostId);
        if (!post || post.status !== "published") {
          throw eventNotFound(lifePostId);
        }
        if (!["public", "members"].includes(post.visibility)) {
          throw eventNotFound(lifePostId);
        }
        const existing = await store.getActiveRegistrationForUser(
          lifePostId,
          userId
        );
        if (!existing) {
          throw registrationNotFound(lifePostId);
        }
        if (existing.status !== "confirmed") {
          throw checkInNotAllowed(lifePostId, existing.id);
        }
        // Like registering, the same party size and note again (a retry after
        // a lost answer, a second tap) returns the registration unchanged, even
        // once the deadline has passed, the maximum was lowered or the event
        // filled up: it writes and audits nothing.
        if (
          existing.partySize === input.partySize &&
          existing.note === (input.note?.trim() ?? "")
        ) {
          return withEventRegistrationSummary(store, post, existing);
        }
        if (!post.registrationEnabled) {
          throw eventNotOpen(
            "Registration is not enabled for this event.",
            lifePostId
          );
        }
        if (
          post.registrationDeadline &&
          new Date(post.registrationDeadline) <= new Date()
        ) {
          throw eventNotOpen("Registration deadline has passed.", lifePostId);
        }
        if (input.partySize > post.registrationMaxPartySize) {
          throw eventPartySizeInvalidForMember(
            lifePostId,
            post.registrationMaxPartySize
          );
        }
        const registeredCount =
          await store.countActiveRegistrationPartySize(lifePostId);
        if (
          post.registrationCapacity !== null &&
          registeredCount - existing.partySize + input.partySize >
            post.registrationCapacity
        ) {
          throw eventCapacityFull(lifePostId, {
            capacity: post.registrationCapacity,
            registeredCount,
            requestedPartySize: input.partySize
          });
        }
        const registration = await store.updateRegistrationForUser(
          lifePostId,
          userId,
          input
        );
        if (!registration) {
          throw registrationNotFound(lifePostId);
        }
        await audit.record(
          memberRegistrationAudit(
            "life_post.registration.member_update",
            userId,
            registration
          )
        );
        return withEventRegistrationSummary(store, post, registration);
      }
    );
  }

  /**
   * An admin's change is checked only for what it changes: the maximum when
   * the party size changes, the capacity when the registration takes more
   * spots than it did. So a party that an earlier, higher maximum or capacity
   * accepted can still be checked in, marked absent, cancelled or made
   * smaller.
   */
  async updateRegistration(
    lifePostId: string,
    registrationId: string,
    input: EventRegistrationUpdateRequest,
    actorAdminUserId?: string | null
  ) {
    return this.repository.withEventRegistrationLock(
      lifePostId,
      async (store, audit) => {
        const post = await store.getById(lifePostId);
        if (!post) {
          throw eventNotFound(lifePostId);
        }
        const registrationBeforeUpdate = await store.getRegistrationById(
          lifePostId,
          registrationId
        );
        if (!registrationBeforeUpdate) {
          throw registrationNotFound(lifePostId, registrationId);
        }
        const nextStatus = input.status ?? registrationBeforeUpdate.status;
        const nextPartySize =
          input.partySize ?? registrationBeforeUpdate.partySize;
        if (
          nextPartySize !== registrationBeforeUpdate.partySize &&
          nextPartySize > post.registrationMaxPartySize
        ) {
          throw eventPartySizeInvalid(
            lifePostId,
            post.registrationMaxPartySize
          );
        }
        const active = isActiveStatus(nextStatus);
        const wasActive = isActiveStatus(registrationBeforeUpdate.status);
        const { userId } = registrationBeforeUpdate;
        if (active && !wasActive && userId) {
          const other = await store.getActiveRegistrationForUser(
            lifePostId,
            userId
          );
          if (other) {
            throw memberRegistrationAlreadyActive(lifePostId, other.id);
          }
        }
        const spotsBefore = wasActive ? registrationBeforeUpdate.partySize : 0;
        const spotsAfter = active ? nextPartySize : 0;
        if (post.registrationCapacity !== null && spotsAfter > spotsBefore) {
          const registeredCount =
            await store.countActiveRegistrationPartySize(lifePostId);
          if (
            registeredCount - spotsBefore + spotsAfter >
            post.registrationCapacity
          ) {
            throw eventCapacityFull(lifePostId, {
              capacity: post.registrationCapacity,
              registeredCount,
              requestedPartySize: nextPartySize
            });
          }
        }
        const registration = await store.updateRegistration(
          lifePostId,
          registrationId,
          eventRegistrationAttendancePatch(
            input,
            registrationBeforeUpdate,
            actorAdminUserId ?? null
          )
        );
        if (!registration) {
          throw registrationNotFound(lifePostId, registrationId);
        }
        await audit.record(
          adminRegistrationUpdateAudit(actorAdminUserId ?? null, registration)
        );
        return registration;
      }
    );
  }

  async exportRegistrationsCsv(lifePostId: string) {
    const post = await this.repository.getById(lifePostId);
    if (!post) {
      return null;
    }
    const registrations =
      await this.repository.listAllRegistrations(lifePostId);
    const csv = eventRegistrationsToCsv(registrations);
    return { post, csv };
  }
}

function isActiveStatus(status: EventRegistration["status"]) {
  return status === "confirmed" || status === "checked_in";
}
