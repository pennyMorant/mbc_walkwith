import { FailedAnswer, usePageHarness } from "./support/page_harness";
import { renderComponent } from "./support/render_vue";
import { noFilters } from "./support/no_filters";

import { useQueryClient, type QueryClient } from "@tanstack/vue-query";
import { describe, expect, test } from "bun:test";
import { ref } from "vue";

import { useAuditLogQuery } from "../src/features/audit/composables/use_audit_log_query";
import { useCareListQuery } from "../src/features/care/composables/use_care_list_query";
import { usePagedListQuery } from "../src/core/query/use_paged_list_query";
import { useLifePostLibraryQuery } from "../src/features/life-posts/composables/use_life_post_library_query";
import { useNotificationDeliveryQuery } from "../src/features/notifications/composables/use_notification_delivery_query";
import { useSermonLibraryQuery } from "../src/features/sermons/composables/use_sermon_library_query";

const api = usePageHarness();
const times = {
  createdAt: "2031-03-01T10:00:00.000Z",
  updatedAt: "2031-03-01T10:00:00.000Z"
};
const request = {
  id: "care-1", userId: "m", memberDisplayName: "Ana", memberEmail: "a@example.com",
  title: "Visit", body: "Please", status: "submitted", ...times
};

type RunningList = {
  more: () => boolean;
  fetching: () => boolean;
  loadMore: () => unknown;
};
/** Each list with its own "load more"; the shared one serves the rest. */
const lists: Record<string, { path: string; open: (client: QueryClient) => RunningList }> = {
  "a shared paged list": {
    path: "/care-requests",
    open: () => {
      const list = usePagedListQuery({
        queryKey: ["list"],
        readPage: async (_key, cursor) => {
          const answer = await fetch(
            `http://localhost/admin/care-requests${cursor ? `?cursor=${cursor}` : ""}`
          );
          return (await answer.json()).data as {
            items: { id: string }[];
            nextCursor: string | null;
          };
        }
      });
      return {
        more: () => list.pages.more,
        fetching: () => list.pages.loading,
        loadMore: list.pages.load
      };
    }
  },
  "the Life library": {
    path: "/life-posts",
    open: (client) => {
      const list = useLifePostLibraryQuery(client);
      return {
        more: () => list.pages.more,
        fetching: () => list.pages.loading,
        loadMore: list.pages.load
      };
    }
  },
  "the audit log": {
    path: "/audit-logs",
    open: (client) => {
      const list = useAuditLogQuery(client);
      return {
        more: () => list.logsQuery.hasNextPage.value,
        fetching: () => list.logsQuery.isFetching.value,
        loadMore: list.loadMore
      };
    }
  },
  "notification deliveries": {
    path: "/notifications/deliveries",
    open: (client) => {
      const list = useNotificationDeliveryQuery(client);
      return {
        more: () => list.deliveriesQuery.hasNextPage.value,
        fetching: () => list.deliveriesQuery.isFetching.value,
        loadMore: list.loadMore
      };
    }
  },
  "the sermon library": {
    path: "/sermons",
    open: (client) => {
      const list = useSermonLibraryQuery(client);
      return {
        more: () => list.sermonsQuery.hasNextPage.value,
        fetching: () => list.sermonsQuery.isFetching.value,
        loadMore: list.loadMore
      };
    }
  }
};

describe("a further page asked for while the list refreshes", () => {
  test.each(Object.entries(lists))("%s finishes the refresh first", async (_name, { path, open }) => {
    let delay = 0;
    api.on(`GET ${path}`, async ({ url }) => {
      await Bun.sleep(delay);
      return { items: [], nextCursor: url.searchParams.get("cursor") ? null : "next" };
    });
    const { client, list } = api.runController(() => {
      const client = useQueryClient();
      return { client, list: open(client) };
    });
    await api.settle(30);
    expect(list.more()).toBe(true);
    const cursors = () =>
      api.sent.filter((sent) => sent.path === path).map((sent) => sent.url.searchParams.get("cursor"));

    delay = 40;
    const refresh = client.invalidateQueries();
    await api.settle(5);
    expect(list.fetching()).toBe(true);
    list.loadMore();
    await refresh;
    expect(cursors()).toEqual([null, null]);
    const query = client.getQueryCache().getAll().find((entry) => entry.state.data)!;
    expect(query.state.isInvalidated).toBe(false);

    delay = 0;
    list.loadMore();
    await api.settle(30);
    expect(cursors()).toEqual([null, null, "next"]);
  });
});

describe("a failed read after the first keeps the loaded rows", () => {
  const load = async (path: string) => (await import(`../src/features/${path}`)).default;
  const pages = { more: false, loading: false, load() {} };
  const failure = "Refresh failed.";

  test("care requests", async () => {
    const html = await renderComponent(await load("care/components/CareRequestResults.vue"), {
      props: {
        filterState: noFilters(), requests: [request], pages, pending: false, errorMessage: "", refreshErrorMessage: failure
      }
    });
    expect(html).toContain("Ana");
    expect(html).toContain(failure);
  });

  test("a care request's follow-ups", async () => {
    const html = await renderComponent(await load("../core/contact/AdminContactNotes.vue"), {
      props: {
        note: "", canWrite: true, disabled: false,
        contacts: [{ id: "f", authorName: "Lee", note: "Called", ...times }],
        pending: false, errorMessage: "", refreshErrorMessage: failure
      }
    });
    expect(html).toContain("Called");
    expect(html).toContain(failure);
  });

  test("admin accounts", async () => {
    const html = await renderComponent(await load("users/components/AdminUserResults.vue"), {
      props: {
        users: [{ id: "u", name: "Lee", email: "u@example.com", role: "viewer", status: "active" }],
        pending: false, errorMessage: "", refreshErrorMessage: failure
      }
    });
    expect(html).toContain("Lee");
    expect(html).toContain(failure);
  });

  test("the sermon library", async () => {
    const props = {
      filters: { query: "", status: "", audioStatus: "", speaker: "", series: "", topic: "" },
      pending: false, fetching: false, error: new Error(failure), hasMore: true,
      topicOptions: [], topicsLoading: false,
      filterState: {
          activeCount: ref(0), hasActiveFilters: ref(false), clear() {}
        }
    };
    const card = await load("sermons/components/SermonLibraryCard.vue");
    const sermon = {
      id: "s", title: "Grace", speaker: "Lee", sermonDate: "2031-03-02", primaryReference: null,
      audio: { status: "missing" }, status: "draft"
    };
    const loaded = await renderComponent(card, { props: { ...props, sermons: [sermon] } });
    expect(loaded).toContain("Grace");
    expect(loaded.split(failure)).toHaveLength(2);
    const empty = await renderComponent(card, { props: { ...props, sermons: [] } });
    expect(empty.split(failure)).toHaveLength(2);
  });

  test("a care request list tells a failed first read from a failed further page", async () => {
    let failing = false;
    api.on("GET /care-requests", ({ url }) => {
      if (failing || url.searchParams.get("cursor")) throw new FailedAnswer(503, "unavailable");
      return { items: [request], nextCursor: "next" };
    });
    const list = api.runController(useCareListQuery);
    await api.settle(30);
    list.pages.load();
    await api.settle(30);
    expect(list.requests.value).toHaveLength(1);
    expect(list.initialError.value).toBeNull();
    expect(list.refreshError.value).not.toBeNull();

    failing = true;
    const first = api.runController(useCareListQuery);
    await api.settle(30);
    expect(first.initialError.value).not.toBeNull();
    expect(first.refreshError.value).toBeNull();
  });
});
