import {
  publicSermonDiscussionGuideSchema,
  type PublicSermonDiscussionGuide,
  type SermonDiscussion,
  type SermonDiscussionGuide,
  type SermonDiscussionResponseCreateRequest,
  type SermonDiscussionSaveRequest
} from "@mbc/api-contracts";

import {
  heldRefusal,
  settleClientRequest
} from "../../shared/idempotency/client_request.js";
import { publishPermissionDenied } from "../sermons/sermon-errors.js";
import type { SermonService } from "../sermons/sermon.service.js";
import {
  sermonDiscussionGuideNotFound,
  sermonDiscussionGuideStateChanged,
  sermonDiscussionResponseInvalid,
  sermonDiscussionResponseSubmissionConflict,
  sermonDiscussionSermonNotFound,
  sermonDiscussionUserRequired,
  sermonDiscussionVisibilityDenied
} from "./sermon-discussion-guide-errors.js";
import {
  hasDiscussion,
  type SermonDiscussionGuideRepository,
  type SermonDiscussionViewer
} from "./sermon-discussion-guide.repository.js";
import { sermonDiscussionGuideAudit } from "./sermon_discussion_guide_audit.js";
import {
  sermonDiscussionResponseAsSubmitted,
  sermonDiscussionResponseCreateRecord
} from "./sermon_discussion_response_client_request.js";

/**
 * A sermon's discussion questions, action steps and prayer prompts. They are
 * part of the sermon: written in its editor, and public while it is.
 */
export class SermonDiscussionGuideService {
  constructor(
    private readonly repository: SermonDiscussionGuideRepository,
    private readonly sermonService: SermonService
  ) {}

  async getForSermon(sermonId: string): Promise<SermonDiscussion> {
    await this.requireSermon(sermonId);
    return discussionOf(await this.repository.getBySermonId(sermonId));
  }

  /** Whoever may not publish may not change what a published sermon shows. */
  async saveForSermon(
    sermonId: string,
    input: SermonDiscussionSaveRequest,
    actor: { id: string | null; canPublish: boolean }
  ): Promise<SermonDiscussion> {
    const sermon = await this.requireSermon(sermonId);
    if (sermon.status === "published" && !actor.canPublish) {
      throw publishPermissionDenied(sermonId);
    }
    const existing = await this.repository.getBySermonId(sermonId);
    if (!existing && input.expectedRevision === null && isEmpty(input)) {
      return discussionOf(null);
    }
    const guide = await this.repository.save(
      sermonId,
      input.expectedRevision,
      {
        questions: input.questions.map((question) => ({
          ...question,
          type: "application",
          sort: 0,
          startSeconds: null
        })),
        actionSteps: input.actionSteps.map((step) => ({
          ...step,
          description: "",
          sort: 0
        })),
        prayerPrompts: input.prayerPrompts
      },
      (saved) => sermonDiscussionGuideAudit(actor.id, saved)
    );
    if (!guide) {
      throw sermonDiscussionGuideStateChanged(sermonId);
    }
    return discussionOf(guide);
  }

  async getPublishedGuideForSermon(
    sermonId: string
  ): Promise<PublicSermonDiscussionGuide> {
    const sermon = await this.sermonService.getPublishedById(sermonId);
    const guide = sermon && (await this.repository.getBySermonId(sermonId));
    if (!guide || !hasDiscussion(guide)) {
      throw sermonDiscussionGuideNotFound(sermonId);
    }
    return publicSermonDiscussionGuideSchema.parse({
      ...guide,
      title: sermon.title,
      sourceLocale: sermon.sourceLocale
    });
  }

  /**
   * A new response. Its clientRequestId makes it idempotent for whoever
   * sends it: the same submission again (a retry after a lost answer) writes
   * nothing and gets the answer the first one got, even when the sermon was
   * withdrawn since; the same id with another response is refused with
   * idempotency_conflict.
   */
  async createResponse(
    guideId: string,
    viewer: SermonDiscussionViewer | null,
    input: SermonDiscussionResponseCreateRequest
  ) {
    if (!viewer) {
      throw sermonDiscussionUserRequired();
    }
    if (input.status !== "private") {
      throw sermonDiscussionVisibilityDenied(guideId, input.status);
    }
    const record = sermonDiscussionResponseCreateRecord(guideId, viewer, input);
    const assertAllowed = await heldRefusal(async () => {
      const guide = await this.repository.getGuideById(guideId);
      if (!guide || !(await this.sermonService.getPublishedById(guide.sermonId))) {
        throw sermonDiscussionGuideNotFound(guideId);
      }
    });
    const result = await this.repository.createResponse(record, (current) => {
      assertAllowed();
      if (!hasDiscussion(current)) {
        throw sermonDiscussionGuideNotFound(guideId);
      }
      // The question may have been taken out since it was read.
      if (
        input.questionId &&
        !current.questions.some((question) => question.id === input.questionId)
      ) {
        throw sermonDiscussionResponseInvalid(guideId, input.questionId);
      }
    });
    if (!result) {
      throw sermonDiscussionGuideNotFound(guideId);
    }
    const response = settleClientRequest(
      result,
      record.clientRequest,
      sermonDiscussionResponseSubmissionConflict
    );
    return result.status === "created"
      ? response
      : sermonDiscussionResponseAsSubmitted(response, record);
  }

  private async requireSermon(sermonId: string) {
    const sermon = await this.sermonService.getById(sermonId);
    if (!sermon) {
      throw sermonDiscussionSermonNotFound(sermonId);
    }
    return sermon;
  }
}

function isEmpty(input: SermonDiscussionSaveRequest) {
  return (
    input.questions.length === 0 &&
    input.actionSteps.length === 0 &&
    input.prayerPrompts.length === 0
  );
}

function discussionOf(guide: SermonDiscussionGuide | null): SermonDiscussion {
  return {
    revision: guide?.revision ?? null,
    questions: (guide?.questions ?? []).map(({ id, prompt }) => ({ id, prompt })),
    actionSteps: (guide?.actionSteps ?? []).map(({ id, title }) => ({ id, title })),
    prayerPrompts: guide?.prayerPrompts ?? []
  };
}
