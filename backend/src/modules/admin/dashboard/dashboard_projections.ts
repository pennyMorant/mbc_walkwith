import type {
  DashboardActionItem,
  DashboardMetric,
  DashboardRecentContent
} from "@mbc/api-contracts";
import type { LifePostSummary } from "../../life/life-post.repository.js";
import type { SermonSummary } from "../../sermons/sermon.repository.js";

const actionMetricDefinitions: Record<
  string,
  Pick<DashboardActionItem, "labelKey" | "summaryKey">
> = {
  review_queue: {
    labelKey: "dashboard.action.reviewSermons",
    summaryKey: "dashboard.action.reviewSermonsSummary"
  },
  life_review_queue: {
    labelKey: "dashboard.action.reviewLifePosts",
    summaryKey: "dashboard.action.reviewLifePostsSummary"
  },
  pending_prayers: {
    labelKey: "dashboard.action.reviewPrayers",
    summaryKey: "dashboard.action.reviewPrayersSummary"
  }
};

/** The coming service has no link yet (`WorshipService.missesVideo`). */
export const worshipVideoItem: DashboardActionItem = {
  id: "worship_video",
  labelKey: "dashboard.action.worshipVideo",
  summaryKey: "dashboard.action.worshipVideoSummary",
  count: 1,
  tone: "warning",
  path: "/worship"
};

/** Co-workers who registered cannot sign in until an owner approves them. */
export function pendingAdminUsersItem(count: number): DashboardActionItem {
  return {
    id: "pending_admin_users",
    labelKey: "dashboard.action.pendingAdminUsers",
    summaryKey: "dashboard.action.pendingAdminUsersSummary",
    count,
    tone: "warning",
    path: "/users"
  };
}

/** People who signed up cannot sign in until a co-worker approves them. */
export function pendingMembersItem(count: number): DashboardActionItem {
  return {
    id: "pending_members",
    labelKey: "dashboard.action.pendingMembers",
    summaryKey: "dashboard.action.pendingMembersSummary",
    count,
    tone: "warning",
    path: "/member-approvals"
  };
}

/** Newcomers whose next contact is today or was before. */
export function dueNewcomersItem(count: number): DashboardActionItem {
  return {
    id: "due_newcomers",
    labelKey: "dashboard.action.dueNewcomers",
    summaryKey: "dashboard.action.dueNewcomersSummary",
    count,
    tone: "warning",
    path: "/newcomers"
  };
}

/** Care requests whose next contact is today or was before. */
export function dueCareItem(count: number): DashboardActionItem {
  return {
    id: "due_care",
    labelKey: "dashboard.action.dueCare",
    summaryKey: "dashboard.action.dueCareSummary",
    count,
    tone: "warning",
    path: "/care"
  };
}

export function buildDashboardActionItems(
  metrics: DashboardMetric[]
): DashboardActionItem[] {
  return metrics.flatMap((metric) => {
    const definition = actionMetricDefinitions[metric.id];
    if (!definition || metric.value === 0 || !metric.path) return [];
    return [
      {
        id: metric.id,
        ...definition,
        count: metric.value,
        tone: metric.tone,
        path: metric.path
      }
    ];
  });
}

export function mergeRecentDashboardContent(
  sermons: SermonSummary[],
  lifePosts: LifePostSummary[],
  limit: number
): DashboardRecentContent[] {
  return [
    ...sermons.map((sermon) => ({
      id: sermon.id,
      resourceType: "sermon" as const,
      title: sermon.title,
      status: sermon.status,
      sourceLocale: sermon.sourceLocale,
      updatedAt: sermon.updatedAt,
      path: resourcePath("/sermons", sermon.id)
    })),
    ...lifePosts.map((post) => ({
      id: post.id,
      resourceType: "life_post" as const,
      title: post.title,
      status: post.status,
      sourceLocale: post.sourceLocale,
      updatedAt: post.updatedAt,
      path: resourcePath("/life-posts", post.id)
    }))
  ]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, limit);
}

function resourcePath(basePath: string, resourceId: string) {
  return `${basePath}?open=${encodeURIComponent(resourceId)}`;
}
