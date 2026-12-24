import type {
  EventCheckInCodeCreateRequest,
  EventRegistration,
  LifePost,
  PublicLifePost
} from "@mbc/api-contracts";

import {
  checkInNotAllowed,
  eventCheckInCodeDisabled,
  eventCheckInCodeExpired,
  eventCheckInCodeInvalid,
  eventNotFound,
  eventNotOpen,
  registrationNotFound
} from "./event_registration_errors.js";
import { memberRegistrationAudit } from "./event_registration_audit.js";
import type {
  EventRegistrationRepository,
  EventRegistrationStore
} from "./event_registration.repository.js";
import { withEventRegistrationSummary } from "./event_registration_summary.js";
import {
  defaultCheckInCodeExpiresAt,
  generateEventCheckInQrPayload,
  generateEventCheckInShortCode,
  requireMemberCheckInWindow
} from "./event_check_in_rules.js";

/**
 * A member check-in writes its audit row inside the registration lock, so the
 * check-in and its audit commit together; checking in again changes nothing
 * and writes none. The answer shows the post as the check-in left it: its
 * registration summary is built inside the lock from the registration the
 * check-in committed, so an admin change committed right after it cannot make
 * the answer deny the check-in.
 */
export class LifeEventAttendanceService {
  constructor(
    private readonly repository: EventRegistrationRepository,
    // The member's view of a post whose registration summary is built.
    private readonly presentPostForMember: (
      post: LifePost,
      userId: string
    ) => Promise<PublicLifePost>
  ) {}

  async checkInForMember(
    lifePostId: string,
    userId: string
  ): Promise<PublicLifePost> {
    const checkedIn = await this.repository.withEventRegistrationLock(
      lifePostId,
      async (store, audit) => {
        const post = await store.getById(lifePostId);
        requireMemberVisibleEvent(post, lifePostId);
        const existing = await store.getActiveRegistrationForUser(
          lifePostId,
          userId
        );
        if (!existing) {
          throw registrationNotFound(lifePostId);
        }
        if (existing.status === "checked_in") {
          return checkedInAnswer(store, post, existing);
        }
        if (existing.status !== "confirmed") {
          throw checkInNotAllowed(lifePostId, existing.id);
        }
        requireMemberCheckInWindow(post, existing.id);
        const registration = await store.checkInRegistrationForUser(
          lifePostId,
          userId,
          {
            checkedInAt: new Date().toISOString(),
            checkInMethod: "member_self",
            checkedInByAdminUserId: null
          }
        );
        if (!registration) {
          throw registrationNotFound(lifePostId);
        }
        await audit.record(
          memberRegistrationAudit(
            "life_post.registration.member_check_in",
            userId,
            registration
          )
        );
        return checkedInAnswer(store, post, registration);
      }
    );
    return this.presentPostForMember(checkedIn.post, userId);
  }

  async createOrRotateCheckInCode(
    lifePostId: string,
    input: EventCheckInCodeCreateRequest,
    actorAdminUserId?: string | null
  ) {
    return this.repository.withEventRegistrationLock(
      lifePostId,
      async (store) => {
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
        if (!input.rotate) {
          const existing = await store.getActiveCheckInCode(lifePostId);
          if (existing) {
            return existing;
          }
        }
        if (input.rotate) {
          await store.disableActiveCheckInCodes(lifePostId);
        }
        return store.createCheckInCode({
          lifePostId,
          qrPayload: generateEventCheckInQrPayload(),
          shortCode: generateEventCheckInShortCode(),
          expiresAt: input.expiresAt ?? defaultCheckInCodeExpiresAt(post),
          createdByAdminUserId: actorAdminUserId ?? null
        });
      }
    );
  }

  async checkInWithCode(rawCode: string, userId: string) {
    const normalizedCode = rawCode.trim();
    const discoveredCode =
      await this.repository.getCheckInCodeByValue(normalizedCode);
    if (!discoveredCode) {
      throw eventCheckInCodeInvalid();
    }
    const checkedIn = await this.repository.withEventRegistrationLock(
      discoveredCode.lifePostId,
      async (store, audit) => {
        const checkInCode = await store.getCheckInCodeByValue(normalizedCode);
        if (!checkInCode) {
          throw eventCheckInCodeInvalid();
        }
        if (checkInCode.disabledAt) {
          throw eventCheckInCodeDisabled(checkInCode.lifePostId);
        }
        if (
          checkInCode.expiresAt &&
          new Date(checkInCode.expiresAt).getTime() <= Date.now()
        ) {
          throw eventCheckInCodeExpired(checkInCode.lifePostId);
        }
        const post = await store.getById(checkInCode.lifePostId);
        requireMemberVisibleEvent(post, checkInCode.lifePostId);
        const existing = await store.getActiveRegistrationForUser(
          checkInCode.lifePostId,
          userId
        );
        if (!existing) {
          throw registrationNotFound(checkInCode.lifePostId);
        }
        if (existing.status === "checked_in") {
          return checkedInAnswer(store, post, existing);
        }
        if (existing.status !== "confirmed") {
          throw checkInNotAllowed(checkInCode.lifePostId, existing.id);
        }
        requireMemberCheckInWindow(post, existing.id);
        const registration = await store.checkInRegistrationForUser(
          checkInCode.lifePostId,
          userId,
          {
            checkedInAt: new Date().toISOString(),
            checkInMethod: "onsite_qr",
            checkedInByAdminUserId: null
          }
        );
        if (!registration) {
          throw registrationNotFound(checkInCode.lifePostId);
        }
        await audit.record(
          memberRegistrationAudit(
            "life_post.registration.qr_check_in",
            userId,
            registration
          )
        );
        return checkedInAnswer(store, post, registration);
      }
    );
    return {
      post: await this.presentPostForMember(checkedIn.post, userId),
      registration: checkedIn.registration
    };
  }
}

async function checkedInAnswer(
  store: EventRegistrationStore,
  post: LifePost,
  registration: EventRegistration
) {
  return {
    post: await withEventRegistrationSummary(store, post, registration),
    registration
  };
}

function requireMemberVisibleEvent(
  post: LifePost | null,
  lifePostId: string
): asserts post is LifePost {
  if (
    !post ||
    post.status !== "published" ||
    !["public", "members"].includes(post.visibility)
  ) {
    throw eventNotFound(lifePostId);
  }
  if (!post.registrationEnabled) {
    throw eventNotOpen(
      "Registration is not enabled for this event.",
      lifePostId
    );
  }
}
