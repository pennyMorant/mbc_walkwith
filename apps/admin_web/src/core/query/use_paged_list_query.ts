import { useInfiniteQuery } from "@tanstack/vue-query";
import { computed, reactive, toValue, type MaybeRefOrGetter } from "vue";

import type { ListPage } from "@/core/api/list_page";

/** The pages a list has not loaded yet, as `AdminLoadMore` shows them. */
export type ListPages = {
  readonly more: boolean;
  readonly loading: boolean;
  load: () => void;
};

/**
 * A list read a page at a time: `rows` holds every page loaded so far, and
 * `pages` loads the next one. The key names the list and its filters, so a
 * changed filter starts again at the first page; a refresh reads the loaded
 * pages again.
 */
export function usePagedListQuery<T, const K extends readonly unknown[]>(options: {
  queryKey: MaybeRefOrGetter<K>;
  readPage: (queryKey: K, cursor?: string) => Promise<ListPage<T>>;
  enabled?: MaybeRefOrGetter<boolean>;
}) {
  const query = useInfiniteQuery({
    queryKey: computed<readonly unknown[]>(() => toValue(options.queryKey)),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, queryKey }) =>
      options.readPage(queryKey as K, pageParam),
    getNextPageParam: (lastPage: ListPage<T>) =>
      lastPage.nextCursor ?? undefined,
    enabled: computed(() => toValue(options.enabled) ?? true)
  });
  const rows = computed<T[]>(
    () => query.data.value?.pages.flatMap((page) => page.items) ?? []
  );
  const pages = reactive({
    more: query.hasNextPage,
    loading: query.isFetchingNextPage,
    load() {
      if (query.hasNextPage.value && !query.isFetchingNextPage.value) {
        void query.fetchNextPage();
      }
    }
  });
  return { query, rows, pages: pages as ListPages };
}
