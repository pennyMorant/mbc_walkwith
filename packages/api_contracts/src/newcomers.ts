import { z } from "zod";

import { uuidListCursorSchema } from "./list_cursor.js";

/** New, being followed up, joined the church, or ended. */
export const newcomerStatusSchema = z.enum([
  "new",
  "contacted",
  "converted_to_member",
  "closed"
]);

/** The statuses of a newcomer still followed up. */
export const openNewcomerStatuses: readonly z.infer<
  typeof newcomerStatusSchema
>[] = ["new", "contacted"];

export const newcomerProfileSchema = z.object({
  id: z.string(),
  externalUserId: z.string().nullable().default(null),
  linkedMemberUserId: z.string().nullable().default(null),
  displayName: z.string(),
  email: z.string().nullable().default(null),
  phone: z.string().nullable().default(null),
  preferredLanguage: z.string().default(""),
  source: z.string().default("app"),
  interest: z.string().default(""),
  status: newcomerStatusSchema.default("new"),
  assigneeAdminUserId: z.string().nullable().default(null),
  assigneeName: z.string().default(""),
  nextFollowUpAt: z.string().nullable().default(null),
  createdAt: z.string(),
  updatedAt: z.string()
});

export const newcomerSubmissionSchema = newcomerProfileSchema.pick({
  id: true,
  displayName: true,
  status: true,
  createdAt: true
});

/**
 * A newcomer welcome form, sent by guests. `clientRequestId` names this
 * submission: the client keeps it while retrying the submission and makes a
 * new one for the next. The same id again returns the first answer; the
 * same id with other details is refused (`idempotency_conflict`).
 */
export const newcomerCreateRequestSchema = z.object({
  clientRequestId: z.string().uuid(),
  externalUserId: z
    .string()
    .trim()
    .min(5)
    .max(160)
    .regex(/^ext_[A-Za-z0-9_-]+$/, "externalUserId must use the ext_ format.")
    .optional(),
  displayName: z.string().trim().min(1).max(120),
  email: z.string().trim().email().optional(),
  phone: z.string().trim().max(60).optional(),
  preferredLanguage: z.string().trim().max(32).default(""),
  source: z.string().trim().max(80).default("app"),
  interest: z.string().trim().max(2000).default("")
}).superRefine((input, context) => {
  if (input.externalUserId || input.email || input.phone) {
    return;
  }
  context.addIssue({
    code: z.ZodIssueCode.custom,
    path: ["externalUserId"],
    message: "Provide an external user id, email, or phone number."
  });
});

export const newcomerUpdateRequestSchema = z
  .object({
    linkedMemberUserId: z.string().trim().max(160).nullable().optional(),
    preferredLanguage: z.string().trim().max(32).optional(),
    interest: z.string().trim().max(2000).optional(),
    status: newcomerStatusSchema.optional(),
    assigneeAdminUserId: z.string().uuid().nullable().optional(),
    assigneeName: z.string().trim().max(120).optional(),
    nextFollowUpAt: z.string().datetime().nullable().optional()
  })
  .refine((input) => Object.values(input).some((value) => value !== undefined), {
    message: "Provide at least one newcomer field to update."
  });

export const newcomerListQuerySchema = z.object({
  limit: z.coerce.number().int().positive().max(500).default(100),
  status: newcomerStatusSchema.optional(),
  assigneeAdminUserId: z.string().uuid().optional(),
  query: z.string().trim().optional(),
  cursor: uuidListCursorSchema.optional()
});

export const newcomerFollowUpSchema = z.object({
  id: z.string(),
  newcomerId: z.string(),
  authorAdminUserId: z.string().nullable().default(null),
  authorName: z.string().default(""),
  note: z.string(),
  createdAt: z.string()
});

/**
 * What an admin wrote down after contacting a newcomer. When to contact them
 * next is the profile's `nextFollowUpAt`. `clientRequestId` names the form
 * submission: the same id again on the same newcomer with the same follow-up
 * returns the follow-up it added, and with another follow-up is refused
 * (`idempotency_conflict`).
 */
export const newcomerFollowUpCreateRequestSchema = z.object({
  clientRequestId: z.string().uuid(),
  note: z.string().trim().min(1).max(4000)
});

export const newcomerProfileListResponseSchema = z.object({
  items: z.array(newcomerProfileSchema),
  nextCursor: z.string().nullable()
});

export const newcomerFollowUpListResponseSchema = z.object({
  items: z.array(newcomerFollowUpSchema)
});

export type NewcomerStatus = z.infer<typeof newcomerStatusSchema>;
export type NewcomerProfile = z.infer<typeof newcomerProfileSchema>;
export type NewcomerSubmission = z.infer<typeof newcomerSubmissionSchema>;
export type NewcomerCreateRequest = z.infer<
  typeof newcomerCreateRequestSchema
>;
export type NewcomerUpdateRequest = z.infer<
  typeof newcomerUpdateRequestSchema
>;
export type NewcomerListQuery = z.infer<typeof newcomerListQuerySchema>;
export type NewcomerFollowUp = z.infer<typeof newcomerFollowUpSchema>;
export type NewcomerFollowUpCreateRequest = z.infer<
  typeof newcomerFollowUpCreateRequestSchema
>;
export type NewcomerProfileListResponse = z.infer<
  typeof newcomerProfileListResponseSchema
>;
export type NewcomerFollowUpListResponse = z.infer<
  typeof newcomerFollowUpListResponseSchema
>;
