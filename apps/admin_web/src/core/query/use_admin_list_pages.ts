import { computed, type Ref } from "vue";

import { uniqueById, type AdminListPage } from "@/core/api/list_pages";

/** The parts of an infinite query a list that loads more reads. */
type PagedQuery<Page> = {
  data: Readonly<Ref<{ pages: Page[] } | undefined>>;
  hasNextPage: Readonly<Ref<boolean>>;
  isFetchingNextPage: Readonly<Ref<boolean>>;
  fetchNextPage: () => Promise<unknown>;
};

/** `getNextPageParam` of an admin list's infinite query. */
export function nextAdminListCursor(page: { nextCursor: string | null }) {
  return page.nextCursor ?? undefined;
}

/**
 * The rows loaded so far and the state of the "load more" control
 * (`AdminLoadMore`). A row that changed while the list was read may come on
 * two pages; it shows once, where it came first.
 */
export function useAdminListPages<Item extends { id: string }>(
  query: PagedQuery<AdminListPage<Item>>
) {
  const items = computed(() =>
    uniqueById(query.data.value?.pages.flatMap((page) => page.items) ?? [])
  );

  function loadMore() {
    if (query.hasNextPage.value && !query.isFetchingNextPage.value) {
      return query.fetchNextPage();
    }
  }

  return {
    items,
    hasMore: computed(() => query.hasNextPage.value),
    loadingMore: computed(() => query.isFetchingNextPage.value),
    loadMore
  };
}
