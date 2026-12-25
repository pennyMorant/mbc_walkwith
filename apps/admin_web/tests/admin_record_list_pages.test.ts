import { useListQueryHarness } from "./support/list_query_harness";

import { beforeEach, describe, expect, test } from "bun:test";
import { computed, ref, type Ref } from "vue";

import type { ListPages } from "../src/core/query/use_paged_list_query";
import { renderComponent } from "./support/render_vue";

const { mount, requests, requestsTo, settle } = useListQueryHarness();

const at = "2031-03-02T10:00:00.000Z";
const ids = [1, 2, 3].map(
  (index) => `00000000-0000-4000-8000-00000000000${index}`
);
const summary = {
  year: 2026,
  totalAmountCents: 9900,
  transactionCount: 3,
  donorCount: 1,
  currency: "USD",
  byCategory: []
};

type List = {
  rows: Readonly<Ref<Array<{ id: string }>>>;
  pages: ListPages;
};
type ListCase = {
  name: string;
  path: string;
  item: (id: string) => Record<string, unknown>;
  /** What the request carries besides the cursor, on every page. */
  filter?: [string, string];
  open: () => Promise<List>;
};

const giving = async () => {
  const { useGivingQueries } = await import(
    "../src/features/giving/composables/use_giving_queries"
  );
  return mount((client) => useGivingQueries(client, 2026));
};
const media = () => import("../src/features/media/composables/use_media_queries");
const plans = async (planId: string | null) => {
  const { useReadingPlanQueries } = await import(
    "../src/features/reading-plans/composables/use_reading_plan_queries"
  );
  return mount(() =>
    useReadingPlanQueries(ref(planId ? { id: planId } : null) as never)
  );
};
const guides = async (guideId: string | null) => {
  const { useSermonDiscussionGuideQueries } = await import(
    "../src/features/sermon-discussion-guides/composables/use_sermon_discussion_guide_queries"
  );
  return mount(() =>
    useSermonDiscussionGuideQueries(ref(guideId ? { id: guideId } : null) as never)
  );
};

const lists: ListCase[] = [
  {
    name: "giving transactions",
    path: "/admin/giving/transactions",
    item: (id) => ({
      id,
      userId: null,
      donorName: "Synthetic Donor",
      donorEmail: null,
      provider: "manual",
      providerTransactionId: null,
      amountCents: 3300,
      currency: "USD",
      category: "offering",
      status: "succeeded",
      givenAt: at,
      createdAt: at
    }),
    filter: ["year", "2026"],
    open: async () => {
      const lists = await giving();
      return { rows: lists.transactions, pages: lists.transactionPages };
    }
  },
  {
    name: "giving statements",
    path: "/admin/giving/statements",
    item: (id) => ({
      id,
      userId: null,
      donorName: "Synthetic Donor",
      donorEmail: null,
      taxYear: 2026,
      totalAmountCents: 3300,
      currency: "USD",
      status: "ready",
      generatedAt: at,
      updatedAt: at,
      downloadAvailable: true
    }),
    filter: ["year", "2026"],
    open: async () => {
      const lists = await giving();
      return { rows: lists.statements, pages: lists.statementPages };
    }
  },
  {
    name: "giving provider events",
    path: "/admin/giving/provider-events",
    item: (id) => ({
      id,
      provider: "stripe",
      providerEventId: `evt_${id}`,
      eventType: "synthetic",
      status: "processed",
      errorMessage: null,
      receivedAt: at,
      processedAt: at
    }),
    open: async () => {
      const lists = await giving();
      return { rows: lists.providerEvents, pages: lists.providerEventPages };
    }
  },
  {
    name: "media library",
    path: "/admin/media",
    item: mediaAsset,
    filter: ["kind", "image"],
    open: async () => {
      const { useMediaLibraryQuery } = await media();
      const list = mount((client) => useMediaLibraryQuery(client));
      return { rows: list.assets, pages: list.pages };
    }
  },
  {
    name: "media cleanup tasks",
    path: "/admin/media/cleanup-tasks",
    item: (id) => ({
      id,
      mediaAssetId: id,
      reason: "unbound_upload",
      status: "failed",
      attempts: 1,
      lastError: "synthetic",
      retryable: true,
      completedAt: null,
      createdAt: at,
      updatedAt: at
    }),
    filter: ["status", "failed"],
    open: async () => {
      const { useMediaCleanupQuery } = await media();
      const list = mount((client) =>
        useMediaCleanupQuery(client, computed(() => true))
      );
      return { rows: list.tasks, pages: list.pages };
    }
  },
  {
    name: "reading plans",
    path: "/admin/reading-plans",
    item: (id) => ({
      id,
      title: "Synthetic plan",
      description: "",
      status: "draft",
      visibility: "public",
      locale: "en",
      durationDays: 1,
      createdAt: at,
      updatedAt: at
    }),
    open: async () => {
      const lists = await plans(null);
      return { rows: lists.plans, pages: lists.planPages };
    }
  },
  {
    name: "reading plan assignments",
    path: "/admin/reading-plans/assignments",
    item: (id) => ({
      id,
      planId: ids[0],
      planTitle: "Synthetic plan",
      planDurationDays: 1,
      attemptNumber: 1,
      userType: "external",
      userId: "synthetic-installation",
      status: "active",
      createdAt: at,
      updatedAt: at
    }),
    filter: ["planId", ids[0]!],
    open: async () => {
      const lists = await plans(ids[0]!);
      return { rows: lists.assignments, pages: lists.assignmentPages };
    }
  },
  {
    name: "sermon discussion guides",
    path: "/admin/sermon-discussion-guides",
    item: (id) => ({
      id,
      sermonId: ids[0],
      revision: 0,
      sourceLocale: "en",
      title: "Synthetic guide",
      summary: "",
      status: "draft",
      audienceType: "public",
      audienceId: null,
      questions: [],
      actionSteps: [],
      prayerPrompts: [],
      generatedMetadata: {},
      publishedAt: null,
      createdAt: at,
      updatedAt: at
    }),
    open: async () => {
      const lists = await guides(null);
      return { rows: lists.guides, pages: lists.guidePages };
    }
  },
  {
    name: "sermon discussion responses",
    path: `/admin/sermon-discussion-guides/${ids[0]}/responses`,
    item: (id) => ({
      id,
      guideId: ids[0],
      questionId: null,
      userType: "external",
      userId: "synthetic-installation",
      status: "shared_with_group",
      content: "Synthetic response",
      createdAt: at,
      updatedAt: at
    }),
    open: async () => {
      const lists = await guides(ids[0]!);
      return { rows: lists.responses, pages: lists.responsePages };
    }
  },
  {
    name: "Bible notes",
    path: "/admin/bible/verse-notes",
    item: (id) => ({
      id,
      verseId: "rom.8.28",
      bookId: "rom",
      chapter: 8,
      verse: 28,
      content: "Synthetic note",
      authorType: "external",
      authorDisplayName: "Synthetic Reader",
      memberUserId: null,
      externalUserId: "synthetic-installation",
      externalDisplayName: null,
      status: "published",
      hiddenAt: null,
      hiddenByAdminUserId: null,
      hiddenReason: null,
      isMine: false,
      createdAt: at,
      updatedAt: at
    }),
    open: async () => {
      const { useBibleNoteQuery } = await import(
        "../src/features/bible-notes/composables/use_bible_note_query"
      );
      const list = mount(() => useBibleNoteQuery());
      return { rows: list.notes, pages: list.notePages };
    }
  },
  {
    name: "Bible knowledge",
    path: "/admin/bible-knowledge",
    item: (id) => ({
      id,
      type: "person",
      locale: "en",
      translationId: "web",
      name: "Synthetic",
      category: "Synthetic",
      summary: "",
      description: "",
      sections: [],
      aliases: [],
      verseAliases: {},
      status: "published"
    }),
    filter: ["locale", "en"],
    open: async () => {
      const { useBibleKnowledgeQuery } = await import(
        "../src/features/bible-knowledge/composables/use_bible_knowledge_query"
      );
      const list = mount(() => useBibleKnowledgeQuery());
      return { rows: list.entities, pages: list.entityPages };
    }
  }
];

function mediaAsset(id: string) {
  return {
    id,
    kind: "image",
    visibility: "public",
    consentStatus: "approved",
    url: `https://media.example.com/${id}.png`,
    originalFileName: `${id}.png`,
    mimeType: "image/png",
    sizeBytes: 1,
    width: null,
    height: null,
    focalX: 50,
    focalY: 50,
    altText: "",
    caption: "",
    copyrightSource: null,
    createdAt: at,
    updatedAt: at
  };
}

// Two pages; the second repeats a row that moved while the list was read.
let item: ListCase["item"] = mediaAsset;
beforeEach(() => {
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = new URL(String(input instanceof Request ? input.url : input));
    requests.push(url);
    const second = url.searchParams.get("cursor") === "page 2~a";
    const data = {
      items: (second ? ids.slice(1) : ids.slice(0, 2)).map((id) => item(id)),
      nextCursor: second ? null : "page 2~a",
      summary
    };
    return new Response(JSON.stringify({ data }), {
      status: 200,
      headers: { "content-type": "application/json" }
    });
  }) as typeof fetch;
});

describe("admin record lists read past their first page", () => {
  for (const list of lists) {
    test(list.name, async () => {
      item = list.item;
      const { rows, pages } = await list.open();
      await settle();
      expect(rows.value.map((row) => row.id)).toEqual(ids.slice(0, 2));
      expect(pages.more).toBe(true);

      pages.load();
      await settle();
      expect(rows.value.map((row) => row.id)).toEqual(ids);
      expect(pages.more).toBe(false);

      // The plan's assignment check asks for one row of the same list.
      const pageRequests = () =>
        requestsTo(list.path).filter(
          (url) => url.searchParams.get("limit") !== "1"
        );
      const [first, next] = pageRequests();
      expect(first!.searchParams.has("cursor")).toBe(false);
      expect(next!.searchParams.get("cursor")).toBe("page 2~a");
      if (list.filter) {
        const [field, value] = list.filter;
        expect(next!.searchParams.get(field)).toBe(value);
      }

      pages.load();
      expect(pageRequests()).toHaveLength(2);
    });
  }

  test("the image picker offers every approved public image", async () => {
    item = mediaAsset;
    const { forgetMediaImages, listMediaImages } = await import(
      "../src/core/api/media"
    );
    forgetMediaImages();
    expect((await listMediaImages()).map((asset) => asset.id)).toEqual(ids);
    for (const request of requestsTo("/admin/media")) {
      expect(request.searchParams.get("kind")).toBe("image");
      expect(request.searchParams.get("visibility")).toBe("public");
      expect(request.searchParams.get("consentStatus")).toBe("approved");
    }
  });

  test("a list that never ends fails instead of loading forever", async () => {
    const { loadAllAdminListPages } = await import("../src/core/api/list_pages");
    await expect(
      loadAllAdminListPages(async () => ({
        items: [{ id: "a" }],
        nextCursor: "same"
      }))
    ).rejects.toThrow("same page twice");
  });
});

test("the giving export asks for every matching gift, not a page", async () => {
  const { exportGivingTransactions } = await import("../src/core/api/giving");
  await exportGivingTransactions({ year: 2026, status: "succeeded" }).catch(
    () => undefined
  );
  expect(requestsTo("/admin/giving/export")[0]!.search).toBe(
    "?year=2026&status=succeeded"
  );
});

test("the load more button shows only while more rows follow", async () => {
  const { default: AdminLoadMore } = await import(
    "../src/core/ui/AdminLoadMore.vue"
  );
  const { useI18n } = await import("../src/core/i18n/i18n");
  useI18n().locale.value = "en";
  const render = (more: boolean) =>
    renderComponent(AdminLoadMore, { props: { pages: { more, loading: false, load: () => {} } } });
  expect(await render(true)).toContain("Load more");
  expect(await render(false)).not.toContain("Load more");
});

test("every record list card offers the rest of its rows", async () => {
  for (const path of [
    "giving/components/GivingTransactionsCard.vue",
    "giving/components/GivingStatementsCard.vue",
    "giving/components/GivingProviderEventsCard.vue",
    "media/components/MediaLibraryCard.vue",
    "media/components/MediaCleanupCard.vue",
    "reading-plans/components/ReadingPlanLibraryPanel.vue",
    "reading-plans/components/ReadingPlanAssignmentsPanel.vue",
    "sermon-discussion-guides/components/SermonDiscussionGuideListCard.vue",
    "sermon-discussion-guides/components/SermonDiscussionResponsesPanel.vue",
    "bible-notes/pages/BibleNotesPage.vue",
    "bible-knowledge/components/BibleKnowledgeEntityListCard.vue",
    "sermons/components/SermonAudioCleanupCard.vue"
  ]) {
    const source = await Bun.file(
      new URL(`../src/features/${path}`, import.meta.url)
    ).text();
    expect(source, path).toContain("<AdminLoadMore");
  }
});
