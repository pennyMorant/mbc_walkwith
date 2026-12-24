import type {
  EventCheckInCodeCreateRequest,
  EventRegistration,
  LifePost,
  PublicLifePost
} from "@mbc/api-contracts";

import {
  checkInNotAllowed,
  eventCheckInCodeInvalid,
  eventNotFound,
  eventNotOpen,
  registrationNotFound
} from "./event_registration_errors.js";
import {
  checkInCodeAudit,
  memberRegistrationAudit
} from "./event_registration_audit.js";
import type {
  EventRegistrationRepository,
  EventRegistrationStore
} from "./event_registration.repository.js";
import { withEventRegistrationSummary } from "./event_registration_summary.js";
import {
  defaultCheckInCodeExpiresAt,
  generateEventCheckInQrPayload,
  generateEventCheckInShortCode,
  requireMemberCheckInWindow,
  requireUsableCheckInCode
} from "./event_check_in_rules.js";

/**
 * A member check-in writes its audit row inside the registration lock, so the
 * check-in and its audit commit together; checking in again changes nothing
 * and writes none. An admin's check-in code request is audited the same way,
 * so a rotation and its audit commit or roll back together.
 *
 * The answer shows the post as the check-in left it: its registration summary
 * is built inside the lock from the registration the check-in committed, so
 * an admin change committed right after it cannot make the answer deny the
 * check-in. A member already checked in gets that state from any code of the
 * event, even one rotated or expired since.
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
        const existing = input.rotate
          ? null
          : await store.getActiveCheckInCode(lifePostId);
        if (input.rotate) {
          await store.disableActiveCheckInCodes(lifePostId);
        }
        const code =
          existing ??
          (await store.createCheckInCode({
            lifePostId,
            qrPayload: generateEventCheckInQrPayload(),
            shortCode: generateEventCheckInShortCode(),
            expiresAt: input.expiresAt ?? defaultCheckInCodeExpiresAt(post),
            createdByAdminUserId: actorAdminUserId ?? null
          }));
        await audit.record(
          checkInCodeAudit(actorAdminUserId ?? null, code, input.rotate)
        );
        return code;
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
        const post = await store.getById(checkInCode.lifePostId);
        const existing = await store.getActiveRegistrationForUser(
          checkInCode.lifePostId,
          userId
        );
        // A member already checked in gets that state even from a code
        // rotated or expired since: rescanning after a lost answer must not
        // say the check-in failed. Only a new check-in needs a usable code.
        if (existing?.status === "checked_in") {
          requireMemberVisibleEvent(post, checkInCode.lifePostId);
          return checkedInAnswer(store, post, existing);
        }
        requireUsableCheckInCode(checkInCode);
        requireMemberVisibleEvent(post, checkInCode.lifePostId);
        if (!existing) {
          throw registrationNotFound(checkInCode.lifePostId);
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
