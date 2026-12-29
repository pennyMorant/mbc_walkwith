import { z } from "zod";

/** 0 for a household that was never saved. */
export const directoryRevisionSchema = z
  .number()
  .int()
  .nonnegative()
  .max(2_147_483_647);

export const directoryNameLimit = 80;
export const directoryCityLimit = 80;
export const directoryPhoneLimit = 40;
export const directoryEmailLimit = 254;
export const directoryHouseholdPeopleLimit = 20;

/** Digits as people write a number, with an extension if it has one. */
export function isDirectoryPhone(value: string) {
  return (
    /^[+(]?\d[\d\s().\-/]*(?:(?:x|ext\.?|#)\s*\d+)?$/i.test(value) &&
    value.replace(/\D/g, "").length >= 7
  );
}

export function isDirectoryEmail(value: string) {
  return z.string().email().safeParse(value).success;
}

const personFields = {
  nameZh: z.string().trim().max(directoryNameLimit).default(""),
  nameEn: z.string().trim().max(directoryNameLimit).default(""),
  /** A child shows by name alone. */
  isChild: z.boolean().default(false),
  /** Whether members see this person; co-workers turn it on once asked. */
  isShown: z.boolean().default(false),
  phone: z
    .string()
    .trim()
    .max(directoryPhoneLimit)
    .refine((phone) => !phone || isDirectoryPhone(phone), {
      message: "This is not a phone number."
    })
    .default(""),
  email: z
    .string()
    .trim()
    .max(directoryEmailLimit)
    .refine((email) => !email || isDirectoryEmail(email), {
      message: "This is not an email address."
    })
    .default(""),
  showsPhone: z.boolean().default(true),
  showsEmail: z.boolean().default(true)
};

export const directoryPersonSaveSchema = z
  .object({
    /** Null for a person the household did not have yet. */
    id: z.string().uuid().nullable().default(null),
    ...personFields
  })
  .superRefine((person, context) => {
    if (!person.nameZh && !person.nameEn) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["nameZh"],
        message: "A person needs a Chinese or an English name."
      });
    }
    if (person.isChild && (person.phone || person.email)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["phone"],
        message: "A child has no phone or email in the directory."
      });
    }
  });

export const directoryHouseholdContentSchema = z.object({
  /** The city alone, never the street. */
  city: z.string().trim().max(directoryCityLimit).default(""),
  people: z
    .array(directoryPersonSaveSchema)
    .min(1)
    .max(directoryHouseholdPeopleLimit)
    .refine((people) => people.some((person) => !person.isChild), {
      message: "A household needs an adult."
    })
    .refine(
      (people) => {
        const ids = people.flatMap((person) => person.id ?? []);
        return new Set(ids).size === ids.length;
      },
      { message: "A person is in the household twice." }
    )
});

export const directoryHouseholdSaveRequestSchema = z.object({
  expectedRevision: directoryRevisionSchema,
  household: directoryHouseholdContentSchema
});

export const directoryHouseholdDeleteQuerySchema = z.object({
  expectedRevision: z.coerce.number().pipe(directoryRevisionSchema)
});

export const directoryDeletedSchema = z.object({ deleted: z.literal(true) });

/** Whose photo: a person's, or the whole family's without one. */
export const directoryPhotoQuerySchema = z.object({
  personId: z.string().uuid().optional()
});

export const directoryPhotoMaxBytes = 5 * 1024 * 1024;

/** The member account a person signs in with. */
export const directoryAccountSchema = z.object({
  id: z.string().uuid(),
  displayName: z.string(),
  email: z.string()
});

export const directoryAccountLinkRequestSchema = z.object({
  /** Null ends the link. */
  memberId: z.string().uuid().nullable()
});

export const directoryPersonSchema = z.object({
  id: z.string().uuid(),
  nameZh: z.string(),
  nameEn: z.string(),
  isChild: z.boolean(),
  isShown: z.boolean(),
  phone: z.string(),
  email: z.string(),
  showsPhone: z.boolean(),
  showsEmail: z.boolean(),
  /** The person's own choice in the App; co-workers cannot undo it. */
  hidesPhone: z.boolean(),
  hidesEmail: z.boolean(),
  photoId: z.string().uuid().nullable(),
  account: directoryAccountSchema.nullable(),
  /** An account proved to own this person's email, for a co-worker to link. */
  suggestedAccount: directoryAccountSchema.nullable()
});

/** A family, or one person living alone, as co-workers keep it. */
export const directoryHouseholdSchema = z.object({
  id: z.string().uuid(),
  city: z.string(),
  photoId: z.string().uuid().nullable(),
  people: z.array(directoryPersonSchema),
  revision: directoryRevisionSchema,
  updatedAt: z.string().datetime()
});

export const directoryOverviewSchema = z.object({
  households: z.array(directoryHouseholdSchema)
});

/** What members see of a person before opening the household. */
export const memberDirectoryPersonSchema = z.object({
  id: z.string().uuid(),
  nameZh: z.string(),
  nameEn: z.string(),
  isChild: z.boolean(),
  photoId: z.string().uuid().nullable()
});

export const memberDirectoryHouseholdSchema = z.object({
  id: z.string().uuid(),
  city: z.string(),
  photoId: z.string().uuid().nullable(),
  people: z.array(memberDirectoryPersonSchema)
});

export const memberDirectoryResponseSchema = z.object({
  households: z.array(memberDirectoryHouseholdSchema)
});

/** One household with the ways to reach its people. */
export const memberDirectoryHouseholdDetailSchema =
  memberDirectoryHouseholdSchema.extend({
    people: z.array(
      memberDirectoryPersonSchema.extend({
        phone: z.string().nullable(),
        email: z.string().nullable()
      })
    )
  });

/** The signed-in member's own entry; null while no account is linked. */
export const myDirectoryEntryResponseSchema = z.object({
  entry: z
    .object({
      nameZh: z.string(),
      nameEn: z.string(),
      isShown: z.boolean(),
      phone: z.string(),
      email: z.string(),
      hidesPhone: z.boolean(),
      hidesEmail: z.boolean()
    })
    .nullable()
});

export const myDirectoryPrivacyRequestSchema = z.object({
  hidesPhone: z.boolean().optional(),
  hidesEmail: z.boolean().optional()
});

export const directoryImportCsvLimit = 500_000;
export const directoryImportRowLimit = 3000;

export const directoryImportPreviewRequestSchema = z.object({
  csv: z.string().min(1).max(directoryImportCsvLimit)
});

export const directoryImportColumnSchema = z.enum([
  "household",
  "nameZh",
  "nameEn",
  "role",
  "city",
  "phone",
  "email",
  "shown"
]);

/**
 * What a column may be called, in English, Spanish, simplified and
 * traditional Chinese first (the template's own headings), then other names.
 */
export const directoryImportHeadings: Record<
  z.infer<typeof directoryImportColumnSchema>,
  readonly [string, string, string, string, ...string[]]
> = {
  household: ["Household", "Familia", "家庭", "家庭", "Family", "家庭编号", "家庭編號"],
  nameZh: ["Chinese name", "Nombre chino", "中文名", "中文名", "中文姓名", "姓名"],
  nameEn: ["English name", "Nombre en inglés", "英文名", "英文名", "英文姓名", "Name", "Nombre"],
  role: ["Adult or child", "Adulto o niño", "大人或孩子", "大人或孩子", "Role"],
  city: ["City", "Ciudad", "城市", "城市"],
  phone: ["Phone", "Teléfono", "电话", "電話", "手机", "手機", "手机号", "手機號碼", "Mobile", "Cell", "Cell phone", "Phone number", "Móvil", "Celular"],
  email: ["Email", "Correo", "邮箱", "電子郵件", "电子邮件", "郵箱", "E-mail"],
  shown: ["Show in the App", "Mostrar en la App", "在 App 显示", "在 App 顯示"]
};

export const directoryImportProblemCodeSchema = z.enum([
  "name_column_missing",
  "column_repeated",
  "cells_broken",
  "text_unreadable",
  "no_rows",
  "too_many_rows",
  "too_many_people",
  "adult_missing",
  "name_missing",
  "text_too_long",
  "role_unknown",
  "shown_unknown",
  "phone_invalid",
  "email_invalid",
  "child_contact",
  "city_differs"
]);

export const directoryImportProblemSchema = z.object({
  /** The line in the file, as a spreadsheet numbers it. */
  line: z.number().int().positive(),
  code: directoryImportProblemCodeSchema
});

export const directoryImportHouseholdSchema = z.object({
  /** The line of its first person, which also names it when it is left out. */
  line: z.number().int().positive(),
  city: z.string(),
  people: z.array(
    directoryPersonSchema.pick({
      nameZh: true,
      nameEn: true,
      isChild: true,
      isShown: true,
      phone: true,
      email: true
    })
  ),
  /** People already in the directory, or on an earlier line, who look the same. */
  sameAs: z.array(z.string())
});

export const directoryImportPreviewSchema = z.object({
  households: z.array(directoryImportHouseholdSchema),
  /** Headings nobody knows: what stands under them is not added. */
  ignoredColumns: z.array(z.string()),
  problems: z.array(directoryImportProblemSchema)
});

export const directoryImportRequestSchema =
  directoryImportPreviewRequestSchema.extend({
    /** Names one submission: sent again, it adds nothing twice. */
    importId: z.string().uuid(),
    /** The first lines of the households to leave out. */
    skipLines: z.array(z.number().int().positive()).max(directoryImportRowLimit)
  });

export const directoryImportResultSchema = z.object({
  householdCount: z.number().int().nonnegative(),
  personCount: z.number().int().nonnegative()
});

export type DirectoryPersonSave = z.infer<typeof directoryPersonSaveSchema>;
export type DirectoryHouseholdContent = z.infer<
  typeof directoryHouseholdContentSchema
>;
export type DirectoryHouseholdSaveRequest = z.infer<
  typeof directoryHouseholdSaveRequestSchema
>;
export type DirectoryAccount = z.infer<typeof directoryAccountSchema>;
export type DirectoryPerson = z.infer<typeof directoryPersonSchema>;
export type DirectoryHousehold = z.infer<typeof directoryHouseholdSchema>;
export type DirectoryOverview = z.infer<typeof directoryOverviewSchema>;
export type MemberDirectoryHousehold = z.infer<
  typeof memberDirectoryHouseholdSchema
>;
export type MemberDirectoryHouseholdDetail = z.infer<
  typeof memberDirectoryHouseholdDetailSchema
>;
export type MyDirectoryEntryResponse = z.infer<
  typeof myDirectoryEntryResponseSchema
>;
export type MyDirectoryPrivacyRequest = z.infer<
  typeof myDirectoryPrivacyRequestSchema
>;
export type DirectoryImportColumn = z.infer<typeof directoryImportColumnSchema>;
export type DirectoryImportProblem = z.infer<
  typeof directoryImportProblemSchema
>;
export type DirectoryImportHousehold = z.infer<
  typeof directoryImportHouseholdSchema
>;
export type DirectoryImportPreview = z.infer<
  typeof directoryImportPreviewSchema
>;
export type DirectoryImportRequest = z.infer<
  typeof directoryImportRequestSchema
>;
export type DirectoryImportResult = z.infer<typeof directoryImportResultSchema>;
