import type { AdminStatusTone } from "@/core/ui/AdminStatusBadge.vue";

/** Where one language's translation of a resource stands. */
export type ContentTranslationState = "generating" | "failed" | "ready" | "missing";

/** A language tab's badge: ready reads as done, missing as waiting. */
export function contentTranslationTone(state: ContentTranslationState): AdminStatusTone {
  return (
    {
      generating: "info",
      failed: "danger",
      ready: "success",
      missing: "warning"
    } satisfies Record<ContentTranslationState, AdminStatusTone>
  )[state];
}
