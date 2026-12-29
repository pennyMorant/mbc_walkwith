import { z } from "zod";
import { contentLocaleSchema } from "./content_localization.js";
import { sortValueSchema } from "./sort.js";

export const sermonDiscussionQuestionTypeSchema = z.enum([
  "observation",
  "interpretation",
  "application",
  "prayer",
  "action"
]);

export const sermonDiscussionResponseStatusSchema = z.enum([
  "private",
  "shared_with_group",
  "hidden",
  "archived"
]);

export const sermonDiscussionQuestionSchema = z.object({
  id: z.string().trim().min(1).max(80),
  type: sermonDiscussionQuestionTypeSchema,
  prompt: z.string().trim().min(1).max(1000),
  sort: sortValueSchema,
  startSeconds: z.number().int().nonnegative().nullable().default(null)
});

export const sermonDiscussionActionStepSchema = z.object({
  id: z.string().trim().min(1).max(80),
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().max(1000).default(""),
  sort: sortValueSchema
});

export const sermonDiscussionQuestionListSchema = z
  .array(sermonDiscussionQuestionSchema)
  .max(50)
  .superRefine(addUniqueIdIssues);

export const sermonDiscussionActionStepListSchema = z
  .array(sermonDiscussionActionStepSchema)
  .max(50)
  .superRefine(addUniqueIdIssues);

export const sermonDiscussionPrayerPromptListSchema = z
  .array(z.string().trim().min(1).max(500))
  .max(50);

/** A sermon's discussion as it is stored; a sermon has one at most. */
export const sermonDiscussionGuideSchema = z.object({
  id: z.string(),
  sermonId: z.string(),
  revision: z.number().int().nonnegative(),
  questions: sermonDiscussionQuestionListSchema.default([]),
  actionSteps: sermonDiscussionActionStepListSchema.default([]),
  prayerPrompts: sermonDiscussionPrayerPromptListSchema.default([]),
  createdAt: z.string(),
  updatedAt: z.string()
});

/**
 * What the App reads. The discussion is public while its sermon is, so its
 * status and audience never vary; they and the title stay for Apps that
 * still read them.
 */
export const publicSermonDiscussionGuideSchema =
  sermonDiscussionGuideSchema.extend({
    sourceLocale: contentLocaleSchema,
    title: z.string(),
    summary: z.literal("").default(""),
    status: z.literal("published").default("published"),
    audienceType: z.literal("public").default("public"),
    audienceId: z.null().default(null),
    publishedAt: z.null().default(null)
  });

/** The discussion part of the sermon editor. */
export const sermonDiscussionSchema = z.object({
  /** Null while the sermon has none; a save sends back what it read. */
  revision: z.number().int().nonnegative().nullable(),
  questions: z
    .array(sermonDiscussionQuestionSchema.pick({ id: true, prompt: true }))
    .max(50)
    .superRefine(addUniqueIdIssues),
  actionSteps: z
    .array(sermonDiscussionActionStepSchema.pick({ id: true, title: true }))
    .max(50)
    .superRefine(addUniqueIdIssues),
  prayerPrompts: sermonDiscussionPrayerPromptListSchema
});

/** Replaces the whole discussion; empty lists take it off the sermon. */
export const sermonDiscussionSaveRequestSchema = sermonDiscussionSchema
  .omit({ revision: true })
  .extend({ expectedRevision: z.number().int().nonnegative().nullable() });

export const sermonDiscussionResponseSchema = z.object({
  id: z.string(),
  guideId: z.string(),
  questionId: z.string().nullable().default(null),
  userType: z.enum(["member", "external"]),
  userId: z.string(),
  status: sermonDiscussionResponseStatusSchema.default("private"),
  content: z.string(),
  createdAt: z.string(),
  updatedAt: z.string()
});

/**
 * A member's or guest's response to a guide. `clientRequestId` names this
 * submission: the client keeps it while retrying the submission and makes a
 * new one for the next. The same id again from the same person returns the
 * response it created; the same id with another response is refused
 * (`idempotency_conflict`).
 */
export const sermonDiscussionResponseCreateRequestSchema = z.object({
  clientRequestId: z.string().uuid(),
  questionId: z.string().trim().min(1).max(80).nullable().optional(),
  content: z.string().trim().min(1).max(5000),
  status: z
    .enum(["private", "shared_with_group"])
    .default("private")
});

export type SermonDiscussion = z.infer<typeof sermonDiscussionSchema>;
export type SermonDiscussionSaveRequest = z.infer<
  typeof sermonDiscussionSaveRequestSchema
>;
export type SermonDiscussionQuestionType = z.infer<
  typeof sermonDiscussionQuestionTypeSchema
>;
export type SermonDiscussionResponseStatus = z.infer<
  typeof sermonDiscussionResponseStatusSchema
>;
export type SermonDiscussionQuestion = z.infer<
  typeof sermonDiscussionQuestionSchema
>;
export type SermonDiscussionActionStep = z.infer<
  typeof sermonDiscussionActionStepSchema
>;
export type SermonDiscussionGuide = z.infer<
  typeof sermonDiscussionGuideSchema
>;
export type PublicSermonDiscussionGuide = z.infer<
  typeof publicSermonDiscussionGuideSchema
>;
export type SermonDiscussionResponse = z.infer<
  typeof sermonDiscussionResponseSchema
>;
export type SermonDiscussionResponseCreateRequest = z.infer<
  typeof sermonDiscussionResponseCreateRequestSchema
>;
function addUniqueIdIssues(
  items: Array<{ id: string }>,
  context: z.RefinementCtx
) {
  const seen = new Set<string>();
  items.forEach((item, index) => {
    if (seen.has(item.id)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Item ids must be unique.",
        path: [index, "id"]
      });
    }
    seen.add(item.id);
  });
}
