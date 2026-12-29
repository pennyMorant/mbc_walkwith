import {
  publicAndroidTestAppSchema,
  type PublicAndroidTestApp
} from "@mbc/api-contracts";
import { z } from "zod";

/**
 * What the setting holds. It keeps a version taken off the site: its build
 * number is still on phones, which refuse a lower one.
 */
const androidAppRecordSchema = publicAndroidTestAppSchema.extend({
  build: z.number().int().positive(),
  withdrawn: z.boolean()
});

export type AndroidAppRecord = z.infer<typeof androidAppRecordSchema>;

export function androidAppRecord(value: unknown): AndroidAppRecord | null {
  return androidAppRecordSchema.safeParse(value).data ?? null;
}

/** The version the site offers, if any. */
export function offeredAndroidApp(value: unknown): PublicAndroidTestApp | null {
  const record = androidAppRecord(value);
  if (!record || record.withdrawn) {
    return null;
  }
  const { version, sizeBytes, url } = record;
  return { version, sizeBytes, url };
}

/** Whether a build may follow what was published: the same only to offer it again. */
export function mayFollow(build: number, before: AndroidAppRecord | null) {
  return (
    !before ||
    build > before.build ||
    (build === before.build && before.withdrawn)
  );
}
