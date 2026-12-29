import type { ZodTypeAny } from "zod";

/**
 * Who may call: anyone; anyone, but a signed-in member gets their own view
 * (guests who write are known by `x-external-user-id`); only a member.
 */
export type SdkAccess = "public" | "optional_member" | "member";

export type SdkOperation = {
  /** "GET /v1/sermons/:sermonId" */
  route: string;
  group: string;
  /** One line in Chinese, for the reference. */
  summary: string;
  access: SdkAccess;
  /** Anything a client must know that the shapes do not say. */
  notes?: string;
  query?: ZodTypeAny;
  body?: ZodTypeAny;
  /** What `data` holds; null when the answer is a file, not JSON. */
  response: ZodTypeAny | null;
  /** A file's media type. */
  file?: string;
  /** Whether `accept-language` chooses the language of the content. */
  localized?: boolean;
  /** Whether a guest names their installation with `x-external-user-id`. */
  guestIdentity?: boolean;
};

type Details = Omit<SdkOperation, "route" | "group" | "summary" | "access">;

/** The operations of one group, written as [route, access, summary, details]. */
export function operations(
  group: string,
  rows: Array<[string, SdkAccess, string, Details]>
): SdkOperation[] {
  return rows.map(([route, access, summary, details]) => ({
    route,
    group,
    access,
    summary,
    ...details
  }));
}
