import type {
  EventRegistrationAdminCreateRequest,
  EventRegistrationListQuery,
  EventRegistrationMemberUpdateRequest,
  EventRegistrationRequest,
  EventRegistrationStatus,
  EventRegistrationUpdateRequest,
  LifePost,
  PublicLifePost
} from "@mbc/api-contracts";

import {
  checkInNotAllowed,
  eventCapacityFull,
  eventNotFound,
  eventNotOpen,
  eventPartySizeInvalid,
  eventPartySizeInvalidForMember,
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
 * checked against. A change committed right after it, such as an admin
 * hiding the post, shows on the next read; it cannot turn the answer into
 * "nothing" after the member's change committed.
 */
export class LifeEventRegistrationService {
  constructor(
    private readonly repository: EventRegistrationRepository,
    // The member's view of a post whose registration summary is built.
    private readonly presentPostForMember: (
      post: LifePost,
      userId: string
    ) => Promise<PublicLifePost>
  ) {}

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
  ): Promise<PublicLifePost> {
    const registered = await this.repository.withEventRegistrationLock(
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
    return this.presentPostForMember(registered, user.id);
  }

  async createRegistrationForAdmin(
    lifePostId: string,
    input: EventRegistrationAdminCreateRequest,
    actorAdminUserId: string | null
  ) {
    return this.repository.withEventRegistrationLock(
      lifePostId,
      async (store, audit) => {
        const post = await store.getById(lifePostId);
        if (!post) {
          throw eventNotFound(lifePostId);
        }
        if (!post.registrationEnabled) {
          throw eventNotOpen(
            "Registration is not enabled for this event.",
            lifePostId
          );
        }
        if (input.partySize > post.registrationMaxPartySize) {
          throw eventPartySizeInvalid(
            lifePostId,
            post.registrationMaxPartySize
          );
        }
        const registeredCount =
          await store.countActiveRegistrationPartySize(lifePostId);
        if (
          post.registrationCapacity !== null &&
          registeredCount + input.partySize > post.registrationCapacity
        ) {
          throw eventCapacityFull(lifePostId, {
            capacity: post.registrationCapacity,
            registeredCount,
            requestedPartySize: input.partySize
          });
        }
        const registration = await store.createRegistration({
          lifePostId,
          userId: null,
          attendeeName: input.attendeeName.trim(),
          attendeeEmail: input.attendeeEmail?.trim() || null,
          partySize: input.partySize,
          note: input.note?.trim() ?? ""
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
  ): Promise<PublicLifePost> {
    const cancelled = await this.repository.withEventRegistrationLock(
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
    return this.presentPostForMember(cancelled, userId);
  }

  async updateEventRegistrationForMember(
    lifePostId: string,
    userId: string,
    input: EventRegistrationMemberUpdateRequest
  ): Promise<PublicLifePost> {
    const updated = await this.repository.withEventRegistrationLock(
      lifePostId,
      async (store, audit) => {
        const post = await store.getById(lifePostId);
        if (!post || post.status !== "published") {
          throw eventNotFound(lifePostId);
        }
        if (!["public", "members"].includes(post.visibility)) {
          throw eventNotFound(lifePostId);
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
        // The same party size and note again (a retry after a lost answer, a
        // second tap) changes nothing, so it writes and audits nothing.
        if (
          existing.partySize === input.partySize &&
          existing.note === (input.note?.trim() ?? "")
        ) {
          return withEventRegistrationSummary(store, post, existing);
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
    return this.presentPostForMember(updated, userId);
  }

  async updateRegistrationStatus(
    lifePostId: string,
    registrationId: string,
    status: EventRegistrationStatus
  ) {
    return this.updateRegistration(lifePostId, registrationId, { status });
  }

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
        if (nextPartySize > post.registrationMaxPartySize) {
          throw eventPartySizeInvalid(
            lifePostId,
            post.registrationMaxPartySize
          );
        }
        if (["confirmed", "checked_in"].includes(nextStatus)) {
          const registeredCount =
            await store.countActiveRegistrationPartySize(lifePostId);
          const currentActivePartySize = ["confirmed", "checked_in"].includes(
            registrationBeforeUpdate.status
          )
            ? registrationBeforeUpdate.partySize
            : 0;
          if (
            post.registrationCapacity !== null &&
            registeredCount - currentActivePartySize + nextPartySize >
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
