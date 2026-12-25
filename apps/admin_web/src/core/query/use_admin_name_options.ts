import { useQueries, useQuery } from "@tanstack/vue-query";
import {
  computed,
  getCurrentScope,
  onScopeDispose,
  ref,
  toValue,
  watch,
  type MaybeRefOrGetter
} from "vue";

import { listAdminUsers } from "@/core/api/admin_users";
import { listGroups } from "@/core/api/groups";
import { loadAllAdminListPages } from "@/core/api/list_pages";
import { getMember, listMembers } from "@/core/api/members";
import { getNewcomer, listNewcomers } from "@/core/api/newcomers";
import { getAdminSermon, listAdminSermons } from "@/core/api/sermons";
import { adminFilterSearchDelayMs } from "@/core/ui/use_admin_filters";

export type AdminNameOption = { title: string; value: string };

/**
 * Pickers keep names for a minute. Saving a group, sermon, member or admin
 * account calls this, so the next page names it at once.
 */
export function refreshAdminNameOptions(queryClient: {
  invalidateQueries(input: { queryKey: unknown[] }): unknown;
}) {
  return queryClient.invalidateQueries({ queryKey: ["admin-name-options"] });
}

/**
 * Group names for pickers that store a group id (a filter or a field), read
 * from every page of the groups list API. The picker shows names; the page
 * still sends the id. `enabled` is false when the account cannot read groups, so no request
 * is made and the picker is not offered.
 */
export function useGroupNameOptions(enabled: MaybeRefOrGetter<boolean>) {
  const query = useQuery({
    queryKey: ["admin-name-options", "groups"],
    queryFn: () =>
      loadAllAdminListPages((cursor) => listGroups({ limit: 100, cursor })),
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

/**
 * Sermon titles for the sermons a list holds only by id: the latest ones in
 * one request, and one lookup for each older sermon the list names.
 */
export function useSermonNames(
  enabled: MaybeRefOrGetter<boolean>,
  ids: MaybeRefOrGetter<readonly string[]>
) {
  const query = useQuery({
    queryKey: ["admin-name-options", "sermons"],
    queryFn: () => listAdminSermons({ limit: 100 }),
    enabled: computed(() => toValue(enabled)),
    staleTime: 60_000
  });
  const latest = computed(
    () =>
      new Map(
        (query.data.value?.items ?? []).map((sermon) => [sermon.id, sermon.title])
      )
  );
  const older = usePersonNames("sermons", enabled, () =>
    query.isPending.value
      ? []
      : toValue(ids).filter((id) => !latest.value.has(id))
  );
  return computed<ReadonlyMap<string, string>>(
    () => new Map([...latest.value, ...older.value])
  );
}

/** How many people, or sermons, a picker lists for one search. */
export const personPickerLimit = 20;

/** Whose names a picker searches: people by name or email, sermons by title. */
export type PersonPickerSource = "members" | "newcomers" | "sermons";

type PersonRecord = { id: string; displayName: string; email: string | null };

const personSources: Record<
  PersonPickerSource,
  {
    search: (query: string) => Promise<PersonRecord[]>;
    byId: (id: string) => Promise<PersonRecord>;
  }
> = {
  members: {
    search: async (query) =>
      (await listMembers({ query, limit: personPickerLimit })).items,
    byId: getMember
  },
  newcomers: {
    search: async (query) =>
      (await listNewcomers({ query, limit: personPickerLimit })).items,
    byId: getNewcomer
  },
  sermons: {
    search: async (query) =>
      (await listAdminSermons({ query, limit: personPickerLimit })).items.map(
        sermonRecord
      ),
    byId: async (id) => sermonRecord(await getAdminSermon(id))
  }
};

function sermonRecord(sermon: { id: string; title: string }): PersonRecord {
  return { id: sermon.id, displayName: sermon.title, email: null };
}

/**
 * What a picker's text searches for. A focused picker first holds the title
 * it shows (a person, or "Everyone"); that is its value, not a search.
 */
export function typedNameSearch(text: string, shownTitle: string) {
  return text === shownTitle ? "" : text;
}

/**
 * People by name for pickers that store a member or newcomer id (a filter
 * or a field), searched by name or email through that list API once typing
 * pauses. The picker shows "Name · email"; the page still sends the id.
 * `enabled` is false when the account cannot read those people
 * (`users:read` for members, `newcomers:read` for newcomers, `sermons:read`
 * for sermons), so no request is made and the picker is not offered.
 */
export function usePersonNameOptions(
  source: PersonPickerSource,
  enabled: MaybeRefOrGetter<boolean>,
  search: MaybeRefOrGetter<string>,
  delayMs = adminFilterSearchDelayMs
) {
  const appliedSearch = ref(toValue(search).trim());
  let timer: ReturnType<typeof setTimeout> | null = null;
  watch(
    () => toValue(search).trim(),
    (next) => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        appliedSearch.value = next;
      }, delayMs);
    }
  );
  if (getCurrentScope()) {
    onScopeDispose(() => {
      if (timer) clearTimeout(timer);
    });
  }
  const query = useQuery({
    queryKey: ["admin-name-options", source, appliedSearch],
    queryFn: () => personSources[source].search(appliedSearch.value),
    enabled: computed(() => toValue(enabled)),
    staleTime: 60_000
  });
  const options = computed<AdminNameOption[]>(() =>
    (query.data.value ?? []).map(personOption)
  );
  return { options, query, appliedSearch };
}

/**
 * The name of one member or newcomer the page already holds by id (a saved
 * link or assignment), so a picker opened on it shows a name, not the id.
 */
export function usePersonName(
  source: PersonPickerSource,
  enabled: MaybeRefOrGetter<boolean>,
  id: MaybeRefOrGetter<string>
) {
  const query = useQuery({
    queryKey: computed(() => ["admin-name-options", source, "by-id", toValue(id)]),
    queryFn: () => personSources[source].byId(toValue(id)),
    enabled: computed(() => toValue(enabled) && Boolean(toValue(id))),
    staleTime: 60_000,
    retry: false
  });
  const option = computed(() =>
    query.data.value ? personOption(query.data.value) : null
  );
  return { option, query };
}

/**
 * Names for the people a list holds by id (assignments name their member
 * or newcomer only by id): one cached lookup per person, made only when
 * the account can read those people. Ids it cannot name are left out, and
 * the list shows them with `shortPersonId`.
 */
export function usePersonNames(
  source: PersonPickerSource,
  enabled: MaybeRefOrGetter<boolean>,
  ids: MaybeRefOrGetter<readonly string[]>
) {
  const uniqueIds = computed(() =>
    toValue(enabled) ? [...new Set(toValue(ids).filter(Boolean))] : []
  );
  const results = useQueries({
    queries: computed(() =>
      uniqueIds.value.map((id) => ({
        queryKey: ["admin-name-options", source, "by-id", id],
        queryFn: () => personSources[source].byId(id),
        staleTime: 60_000,
        retry: false
      }))
    )
  });
  return computed(() => {
    const names = new Map<string, string>();
    for (const result of results.value) {
      const person = result.data;
      if (person) names.set(person.id, person.displayName);
    }
    return names;
  });
}

/**
 * A person a list holds by id: their name when it could be read, else the
 * kind of person and a short id ("Member 1516f3de").
 */
export function personNameOrShort(
  t: (key: string) => string,
  names: ReadonlyMap<string, string>,
  id: string,
  kind: "member" | "newcomer" | "installation" = "member"
) {
  return names.get(id) ?? t(`people.${kind}Short`).replace("{id}", shortPersonId(id));
}

/** The first part of an id, enough to tell two people apart. */
export function shortPersonId(id: string) {
  return id.replace(/-/g, "").slice(0, 8);
}

export function personOption(person: PersonRecord): AdminNameOption {
  return {
    title: person.email ? `${person.displayName} · ${person.email}` : person.displayName,
    value: person.id
  };
}

/**
 * Admin accounts by name, for pickers that store an admin account id (an
 * assignee) and for naming the account behind an audit entry. The list
 * needs `users:read`; without it `enabled` is false and nothing is asked.
 */
export function useAdminAccountNameOptions(enabled: MaybeRefOrGetter<boolean>) {
  const query = useQuery({
    queryKey: ["admin-name-options", "admin-accounts"],
    queryFn: listAdminUsers,
    enabled: computed(() => toValue(enabled)),
    staleTime: 60_000
  });
  const options = computed<AdminNameOption[]>(() =>
    (query.data.value ?? [])
      .map((account) => ({
        title: `${account.name} · ${account.email}`,
        value: account.id
      }))
      .sort((first, second) => first.title.localeCompare(second.title))
  );
  return { options, query };
}
