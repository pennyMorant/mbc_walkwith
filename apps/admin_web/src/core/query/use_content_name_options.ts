import type { AdminPermission } from "@mbc/api-contracts";
import { useQuery } from "@tanstack/vue-query";
import { computed, toValue, type MaybeRefOrGetter } from "vue";

import { listCourses } from "@/core/api/courses";
import { listGroups } from "@/core/api/groups";
import { loadAllAdminListPages } from "@/core/api/list_pages";
import { listReadingPlans } from "@/core/api/reading_plans";
import type { AdminNameOption } from "@/core/query/use_admin_name_options";

/** Content a record points to by id. Sermons are searched (`AdminMemberPicker`). */
export type ContentKind =
  | "group"
  | "course"
  | "reading_plan";

const kinds: Record<
  ContentKind,
  { permission: AdminPermission; list: () => Promise<AdminNameOption[]> }
> = {
  group: {
    permission: "groups:read",
    list: async () =>
      (
        await loadAllAdminListPages((cursor) => listGroups({ limit: 100, cursor }))
      ).map((group) => ({ title: group.name, value: group.id }))
  },
  course: {
    permission: "courses:read",
    list: async () =>
      titled(await loadAllAdminListPages((cursor) => listCourses({ limit: 100, cursor })))
  },
  reading_plan: {
    permission: "reading_plans:read",
    list: async () =>
      titled(
        await loadAllAdminListPages((cursor) => listReadingPlans({ limit: 100, cursor }))
      )
  }
};

function titled(items: Array<{ id: string; title: string }>): AdminNameOption[] {
  return items.map((item) => ({ title: item.title, value: item.id }));
}

/**
 * The content of one kind by name, for a field that keeps its id. `canPick`
 * is false when the account cannot read that kind; nothing is asked then.
 */
export function useContentNameOptions(
  kind: MaybeRefOrGetter<ContentKind | null>,
  can: (permission: AdminPermission) => boolean
) {
  const canPick = computed(() => {
    const value = toValue(kind);
    return value !== null && can(kinds[value].permission);
  });
  const query = useQuery({
    queryKey: computed(() => ["admin-name-options", "content", toValue(kind)]),
    queryFn: async () => {
      const value = toValue(kind);
      return value ? kinds[value].list() : [];
    },
    enabled: canPick,
    staleTime: 60_000
  });
  const options = computed(() =>
    [...(query.data.value ?? [])].sort((first, second) =>
      first.title.localeCompare(second.title)
    )
  );
  return { canPick, failed: query.isError, loading: query.isFetching, options };
}
