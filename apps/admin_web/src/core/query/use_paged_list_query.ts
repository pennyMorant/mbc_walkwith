import { useInfiniteQuery } from "@tanstack/vue-query";
import { computed, reactive, toValue, type MaybeRefOrGetter } from "vue";

import { uniqueBy, type AdminListPage } from "@/core/api/list_pages";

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
 * pages again. While it does, `pages` is loading: reading a further page would
 * cancel the refresh and keep the rows it was to replace. A row that changed
 * while the list was read may come on two pages; it shows once, where it came
 * first.
 */
export function usePagedListQuery<
  Page extends AdminListPage<{ id: string }>,
  const K extends readonly unknown[]
>(options: {
  queryKey: MaybeRefOrGetter<K>;
  readPage: (queryKey: K, cursor?: string) => Promise<Page>;
  enabled?: MaybeRefOrGetter<boolean>;
}) {
  const query = useInfiniteQuery({
    queryKey: computed<readonly unknown[]>(() => toValue(options.queryKey)),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, queryKey }) =>
      options.readPage(queryKey as K, pageParam),
    getNextPageParam: (lastPage: Page) => lastPage.nextCursor ?? undefined,
    enabled: computed(() => toValue(options.enabled) ?? true)
  });
  const rows = computed<Page["items"]>(() =>
    uniqueBy(
      query.data.value?.pages.flatMap((page) => page.items) ?? [],
      (row) => row.id
    )
  );
  const pages = reactive({
    more: query.hasNextPage,
    loading: query.isFetching,
    load() {
      if (query.hasNextPage.value && !query.isFetching.value) {
        void query.fetchNextPage();
      }
    }
  });
  return { query, rows, pages: pages as ListPages };
}
