import { useListQueryHarness } from "./support/list_query_harness";

import { describe, expect, test } from "bun:test";
import { computed, ref } from "vue";

const harness = useListQueryHarness();
const { lastRequest, mount, requestsTo, settle, settleSearch } = harness;

// Each list sends what its filter bar holds: a select at once, a search
// after typing pauses, and Clear filters puts the first request back.
describe("list filters reach their backend request", () => {
  test("prayer requests", async () => {
    const { usePrayerListQuery } = await import(
      "../src/features/prayer/composables/use_prayer_list_query"
    );
    const state = mount((client) => usePrayerListQuery(client));
    await settle();
    expect(lastRequest("/admin/prayer-requests").search).toBe("?limit=50");

    state.filters.status = "pending";
    state.filters.groupId = "group-1";
    await settle();
    const filtered = lastRequest("/admin/prayer-requests").searchParams;
    expect(filtered.get("status")).toBe("pending");
    expect(filtered.get("groupId")).toBe("group-1");

    const before = requestsTo("/admin/prayer-requests").length;
    state.filters.query = "heal";
    await settle();
    expect(requestsTo("/admin/prayer-requests").length).toBe(before);
    await settleSearch();
    expect(lastRequest("/admin/prayer-requests").searchParams.get("query")).toBe("heal");

    state.filterState.clear();
    await settle();
    expect(lastRequest("/admin/prayer-requests").search).toBe("?limit=50");
  });

  for (const list of lists) {
    test(list.name, async () => {
      const { form, state } = await list.mount();
      await settle();
      const first = lastRequest(list.path).search;

      if (list.select) {
        const [field, value, param = field] = list.select;
        form[field] = value;
        await settle();
        expect(lastRequest(list.path).searchParams.get(param)).toBe(value);
      }

      if (list.typed) {
        const [typedField, typedValue, typedParam = typedField] = list.typed;
        const before = requestsTo(list.path).length;
        form[typedField] = typedValue;
        await settle();
        expect(requestsTo(list.path).length).toBe(before);
        await settleSearch();
        expect(lastRequest(list.path).searchParams.get(typedParam)).toBe(typedValue);
      }

      state.clear();
      await settle();
      expect(lastRequest(list.path).search).toBe(first);
    });
  }
});

type Form = Record<string, unknown>;
type ListCase = {
  name: string;
  path: string;
  mount: () => Promise<{ form: Form; state: { clear(): void } }>;
  /** A select: field, value, and the request parameter when it differs. */
  select?: [string, string, string?];
  /** A typed field (search or text), which waits for typing to pause. */
  typed?: [string, string, string?];
};

const lists: ListCase[] = [
  ...givingLists(),
  {
    name: "sermons",
    path: "/admin/sermons",
    mount: async () => {
      const { useSermonLibraryQuery } = await import(
        "../src/features/sermons/composables/use_sermon_library_query"
      );
      const query = mount((client) => useSermonLibraryQuery(client));
      return { form: query.filters, state: query.filterState };
    },
    select: ["status", "published"],
    typed: ["speaker", "Chen"]
  },
  {
    name: "sermon discussion guides",
    path: "/admin/sermon-discussion-guides",
    mount: async () => {
      const { useSermonDiscussionGuideQueries } = await import(
        "../src/features/sermon-discussion-guides/composables/use_sermon_discussion_guide_queries"
      );
      const query = mount(() => useSermonDiscussionGuideQueries(ref(null)));
      return { form: query.filters, state: query.guideFilterState };
    },
    select: ["sermonId", "sermon-1"],
    typed: ["query", "hope"]
  },
  {
    name: "life posts",
    path: "/admin/life-posts",
    mount: async () => {
      const { useLifePostLibraryQuery } = await import(
        "../src/features/life-posts/composables/use_life_post_library_query"
      );
      const query = mount((client) => useLifePostLibraryQuery(client));
      return { form: query.filters, state: query.filterState };
    },
    select: ["visibility", "members"],
    typed: ["query", "picnic"]
  },
  {
    name: "Bible knowledge",
    path: "/admin/bible-knowledge",
    mount: async () => {
      const { useBibleKnowledgeQuery } = await import(
        "../src/features/bible-knowledge/composables/use_bible_knowledge_query"
      );
      const query = mount(() => useBibleKnowledgeQuery());
      return { form: query.filters, state: query.filterState };
    },
    select: ["type", "person"],
    typed: ["query", "Ruth"]
  },
  {
    name: "Bible notes",
    path: "/admin/bible/verse-notes",
    mount: async () => {
      const { useBibleNoteQuery } = await import(
        "../src/features/bible-notes/composables/use_bible_note_query"
      );
      const query = mount(() => useBibleNoteQuery());
      return { form: query.filters, state: query.filterState };
    },
    select: ["status", "hidden"],
    typed: ["verseId", "JHN.3.16"]
  },
  {
    name: "media library",
    path: "/admin/media",
    mount: async () => {
      const { useMediaLibraryQuery } = await import(
        "../src/features/media/composables/use_media_queries"
      );
      const query = mount((client) => useMediaLibraryQuery(client));
      return { form: query.filters, state: query.filterState };
    },
    select: ["consentStatus", "approved"]
  },
  {
    name: "groups",
    path: "/admin/groups",
    mount: async () => {
      const { useGroupCatalogQuery } = await import(
        "../src/features/groups/composables/use_group_catalog_query"
      );
      const query = mount((client) => useGroupCatalogQuery(client));
      return { form: query.filters, state: query.filterState };
    },
    select: ["status", "active"],
    typed: ["query", "youth"]
  },
  {
    name: "courses",
    path: "/admin/courses",
    mount: async () => {
      const { useCourseCatalogQuery } = await import(
        "../src/features/courses/composables/use_course_catalog_query"
      );
      const query = mount((client) => useCourseCatalogQuery(client));
      return { form: query.filters, state: query.filterState };
    },
    select: ["visibility", "members"],
    typed: ["query", "alpha"]
  },
  {
    name: "course enrollments",
    path: "/enrollments",
    mount: async () => {
      const { useCourseWorkspaceQueries } = await import(
        "../src/features/courses/composables/use_course_workspace_queries"
      );
      const query = mount((client) =>
        useCourseWorkspaceQueries(computed(() => "course-1"), client, (key) => key)
      );
      return { form: query.enrollmentFilters, state: query.enrollmentFilterState };
    },
    select: ["status", "waitlisted"],
    typed: ["query", "Lee"]
  },
  {
    name: "reading plans",
    path: "/admin/reading-plans",
    mount: async () => {
      const { useReadingPlanQueries } = await import(
        "../src/features/reading-plans/composables/use_reading_plan_queries"
      );
      const query = mount(() => useReadingPlanQueries(ref(null)));
      return { form: query.filters, state: query.planFilterState };
    },
    select: ["locale", "zh-Hans"],
    typed: ["query", "psalms"]
  },
  {
    name: "discipleship journeys",
    path: "/admin/discipleship/journeys",
    mount: async () => {
      const { useDiscipleshipQueries } = await import(
        "../src/features/discipleship/composables/use_discipleship_queries"
      );
      const query = mount(() => useDiscipleshipQueries(ref(null)));
      return { form: query.filters, state: query.journeyFilterState };
    },
    select: ["status", "active"],
    typed: ["query", "first steps"]
  },
  {
    name: "serving assignments",
    path: "/admin/serving/assignments",
    mount: async () => {
      const { useServingWorkspaceState } = await import(
        "../src/features/serving/composables/use_serving_workspace_state"
      );
      const query = mount(() => useServingWorkspaceState());
      return { form: query.assignmentFilters, state: query.assignmentFilterState };
    },
    select: ["status", "confirmed"],
    typed: ["query", "usher"]
  },
  {
    name: "serving availability",
    path: "/admin/serving/availability",
    mount: async () => {
      const { useServingWorkspaceState } = await import(
        "../src/features/serving/composables/use_serving_workspace_state"
      );
      const query = mount(() => useServingWorkspaceState());
      return { form: query.availabilityFilters, state: query.availabilityFilterState };
    },
    select: ["userId", "user-1"]
  },
  {
    name: "members",
    path: "/admin/members",
    mount: async () => {
      const { useMemberListQuery } = await import(
        "../src/features/members/composables/use_member_list_query"
      );
      const query = mount((client) => useMemberListQuery(client));
      return { form: query.filters, state: query.filterState };
    },
    select: ["fellowshipGroupId", "group-1"],
    typed: ["query", "Grace"]
  },
  {
    name: "newcomers",
    path: "/admin/newcomers",
    mount: async () => {
      const { useNewcomerListQuery } = await import(
        "../src/features/newcomers/composables/use_newcomer_list_query"
      );
      const query = mount((client) => useNewcomerListQuery(client));
      return { form: query.filters, state: query.filterState };
    },
    select: ["status", "contacted"],
    typed: ["query", "Jordan"]
  },
  {
    name: "notification deliveries",
    path: "/admin/notifications/deliveries",
    mount: async () => {
      const { useNotificationDeliveryQuery } = await import(
        "../src/features/notifications/composables/use_notification_delivery_query"
      );
      const query = mount((client) => useNotificationDeliveryQuery(client));
      return { form: query.filters, state: query.filterState };
    },
    select: ["type", "sermon_published"]
  },
  {
    name: "audit logs",
    path: "/admin/audit-logs",
    mount: async () => {
      const { useAuditLogQuery } = await import(
        "../src/features/audit/composables/use_audit_log_query"
      );
      const query = mount((client) => useAuditLogQuery(client));
      return { form: query.filters, state: query.filterState };
    },
    // The action is picked by its verb; the record id is typed.
    select: ["action", ".update"],
    typed: ["resourceId", "sermon-1"]
  },
  {
    name: "jobs",
    path: "/admin/jobs",
    mount: async () => {
      const { useJobQueueQuery } = await import(
        "../src/features/jobs/composables/use_job_queue_query"
      );
      const query = mount((client) => useJobQueueQuery(client));
      return { form: query.filters, state: query.filterState };
    },
    // The sermon picked by title reaches the request as its id.
    select: ["sermonId", "sermon-1", "resourceId"]
  },
  {
    name: "settings",
    path: "/admin/settings",
    mount: async () => {
      const { useSettingsQuery } = await import(
        "../src/features/settings/composables/use_settings_query"
      );
      const query = mount((client) => useSettingsQuery(client));
      return { form: query.filters, state: query.filterState };
    },
    select: ["category", "member"],
    typed: ["query", "timezone"]
  }
];

// The giving page holds one filter bar per card; each reaches its own request.
function givingLists(): ListCase[] {
  const giving = async () => {
    const { useGivingQueries } = await import(
      "../src/features/giving/composables/use_giving_queries"
    );
    return mount((client) => useGivingQueries(client, 2026));
  };
  return [
    {
      name: "giving transactions",
      path: "/admin/giving/transactions",
      mount: async () => {
        const query = await giving();
        return { form: query.filters, state: query.transactionFilterState };
      },
      select: ["status", "refunded"],
      typed: ["category", "missions"]
    },
    {
      name: "giving reconciliation",
      path: "/admin/giving/reconciliation",
      mount: async () => {
        const query = await giving();
        return { form: query.reconciliationFilters, state: query.reconciliationFilterState };
      },
      select: ["status", "needs_review"]
    },
    {
      name: "giving statements",
      path: "/admin/giving/statements",
      mount: async () => {
        const query = await giving();
        return { form: query.statementFilters, state: query.statementFilterState };
      },
      select: ["status", "ready"]
    },
    {
      name: "giving provider events",
      path: "/admin/giving/provider-events",
      mount: async () => {
        const query = await giving();
        return { form: query.providerEventFilters, state: query.providerEventFilterState };
      },
      select: ["status", "failed"],
      typed: ["query", "evt_1"]
    }
  ];
}
