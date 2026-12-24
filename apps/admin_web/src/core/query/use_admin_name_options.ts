import { useQuery } from "@tanstack/vue-query";
import { computed, type MaybeRefOrGetter, toValue } from "vue";

import { listGroups } from "@/core/api/groups";
import { listAdminSermons } from "@/core/api/sermons";

export type AdminNameOption = { title: string; value: string };

/**
 * Group names for pickers that store a group id (a filter or a field), read
 * from the groups list API. The picker shows names; the page still sends the
 * id. `enabled` is false when the account cannot read groups, so no request
 * is made and the picker is not offered.
 */
export function useGroupNameOptions(enabled: MaybeRefOrGetter<boolean>) {
  const query = useQuery({
    queryKey: ["admin-name-options", "groups"],
    queryFn: () => listGroups({ limit: 100 }),
    enabled: computed(() => toValue(enabled)),
    staleTime: 60_000
  });
  const options = computed<AdminNameOption[]>(() =>
    (query.data.value ?? [])
      .map((group) => ({ title: group.name, value: group.id }))
      .sort((first, second) => first.title.localeCompare(second.title))
  );
  return { options, query };
}

/** The latest sermons by title, for pickers that store a sermon id. */
export function useSermonNameOptions(enabled: MaybeRefOrGetter<boolean>) {
  const query = useQuery({
    queryKey: ["admin-name-options", "sermons"],
    queryFn: () => listAdminSermons({ limit: 100 }),
    enabled: computed(() => toValue(enabled)),
    staleTime: 60_000
  });
  const options = computed<AdminNameOption[]>(() =>
    (query.data.value?.items ?? []).map((sermon) => ({
      title: sermon.title,
      value: sermon.id
    }))
  );
  return { options, query };
}
