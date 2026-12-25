import type {
  LifePost,
  LifePostCreateRequest,
  LifePostPublishRequest,
  LifePostUpdateRequest
} from "@mbc/api-contracts";

import {
  heldRefusal,
  settleClientRequest
} from "../../shared/idempotency/client_request.js";
import type { AuditLogInput } from "../audit/audit.repository.js";
import type { NotificationIntent } from "../notifications/notification_intent_copy.js";
import { lifePostPublishIntent } from "../notifications/notification_intents.js";
import {
  lifePostCreateRequestConflict,
  lifePostScheduleInvalid,
  lifePostStateChanged
} from "./life-post-errors.js";
import type { LifePostRepository } from "./life-post.repository.js";
import type { MediaReferenceValidator } from "../media/media_reference.validator.js";
import {
  lifePostChangeAudit,
  lifePostCreateAudit,
  lifePostDeleteAudit,
  lifePostPublishAudit,
  type LifePostChangeAction
} from "./life_post_audit.js";
import { lifePostClientRequest } from "./life_post_create_request.js";
import {
  type LifePostMutationContext,
  validateLifePostMutation
} from "./life_post_mutation_policy.js";

/**
 * Life post changes are audited here, in the change's transaction: the
 * repository records the row this service builds (life_post_audit.ts), so a
 * failed audit undoes the change and the request can be retried with the
 * same revision. A publish that asks for the App notification queues it in
 * the same transaction (the notification outbox); it is sent after the
 * commit.
 */
export class LifePostWriteService {
  constructor(
    private readonly repository: LifePostRepository,
    private readonly mediaReferenceValidator: MediaReferenceValidator
  ) {}

  /**
   * A new post. Its clientRequestId makes it idempotent: the same post again
   * (a retry after a lost answer, a second click) returns the post the first
   * one created, as it is now, without checking the image, writing or
   * auditing; the same id with another post is refused with
   * idempotency_conflict.
   */
  async create(input: LifePostCreateRequest, actorUserId: string | null) {
    const { clientRequestId, ...draft } = input;
    validateLifePostSchedule(draft.startsAt ?? null, draft.endsAt ?? null);
    const submission = lifePostClientRequest(clientRequestId, draft);
    const result = await this.repository.create(
      draft,
      submission,
      await heldRefusal(() => this.validateImageReference(draft.imageMediaId)),
      (post) => lifePostCreateAudit(actorUserId, post)
    );
    return settleClientRequest(result, submission, (earlier) =>
      lifePostCreateRequestConflict(earlier.id)
    );
  }

  update(
    id: string,
    input: LifePostUpdateRequest,
    context: LifePostMutationContext
  ) {
    return this.changeAs("life_post.update", id, input, context);
  }

  // Applies input to the post at the context's revision. The repository
  // applies it only while the post still has that revision, so existing is
  // the audit row's before.
  private async change(
    id: string,
    input: LifePostUpdateRequest,
    context: LifePostMutationContext,
    audit: (before: LifePost, after: LifePost) => AuditLogInput,
    notify?: (after: LifePost) => NotificationIntent | null
  ) {
    const existing = await this.repository.getById(id);
    if (!existing) {
      return null;
    }
    assertExpectedRevision(existing, context.expectedRevision);
    validateLifePostSchedule(
      input.startsAt === undefined ? existing.startsAt : input.startsAt,
      input.endsAt === undefined ? existing.endsAt : input.endsAt
    );
    validateLifePostMutation(existing, input, context);
    if (input.imageMediaId !== undefined) {
      await this.validateImageReference(input.imageMediaId);
    }
    const updated = await this.repository.update(
      id,
      input,
      { expectedRevision: context.expectedRevision },
      (after) => audit(existing, after),
      notify
    );
    if (updated) {
      return updated;
    }
    const current = await this.repository.getById(id);
    if (!current) {
      return null;
    }
    validateLifePostMutation(current, input, context);
    throw lifePostStateChanged(id);
  }

  // The audit row records whether the publish asked for the App
  // notification, and the publish queues it in its transaction.
  publish(
    id: string,
    input: LifePostPublishRequest,
    context: LifePostMutationContext
  ) {
    return this.change(
      id,
      {
        ...input.content,
        visibility: input.visibility,
        status: "published"
      },
      context,
      (before, after) =>
        lifePostPublishAudit(
          context.actorUserId,
          input.notifyApp,
          before,
          after
        ),
      (after) =>
        input.notifyApp
          ? lifePostPublishIntent(after, input.notification)
          : null
    );
  }

  unpublish(id: string, context: LifePostMutationContext) {
    return this.changeAs(
      "life_post.unpublish",
      id,
      { visibility: "private", status: "draft" },
      context
    );
  }

  submitReview(id: string, context: LifePostMutationContext) {
    return this.changeAs(
      "life_post.submit_review",
      id,
      { status: "needs_review" },
      context
    );
  }

  returnDraft(id: string, context: LifePostMutationContext) {
    return this.changeAs(
      "life_post.return_draft",
      id,
      { status: "draft" },
      context
    );
  }

  archive(id: string, context: LifePostMutationContext) {
    return this.changeAs(
      "life_post.archive",
      id,
      { status: "archived", visibility: "private" },
      context
    );
  }

  private changeAs(
    action: LifePostChangeAction,
    id: string,
    input: LifePostUpdateRequest,
    context: LifePostMutationContext
  ) {
    return this.change(id, input, context, (before, after) =>
      lifePostChangeAudit(action, context.actorUserId, before, after)
    );
  }

  async delete(id: string, context: LifePostMutationContext) {
    const existing = await this.repository.getById(id);
    if (!existing) {
      return false;
    }
    assertExpectedRevision(existing, context.expectedRevision);
    validateLifePostMutation(existing, {}, context);
    const deleted = await this.repository.delete(
      id,
      { expectedRevision: context.expectedRevision },
      (post) => lifePostDeleteAudit(context.actorUserId, post)
    );
    if (deleted) {
      return true;
    }
    const current = await this.repository.getById(id);
    if (!current) {
      return false;
    }
    validateLifePostMutation(current, {}, context);
    throw lifePostStateChanged(id);
  }

  private async validateImageReference(mediaId: string | null | undefined) {
    if (mediaId) {
      await this.mediaReferenceValidator.assertPublicImageReference(mediaId);
    }
  }
}

function assertExpectedRevision(post: LifePost, expectedRevision: number) {
  if (post.revision !== expectedRevision) {
    throw lifePostStateChanged(post.id);
  }
}

function validateLifePostSchedule(
  startsAt: string | null | undefined,
  endsAt: string | null | undefined
) {
  if (!startsAt || !endsAt) {
    return;
  }
  if (new Date(endsAt).getTime() <= new Date(startsAt).getTime()) {
    throw lifePostScheduleInvalid({ startsAt, endsAt });
  }
}
