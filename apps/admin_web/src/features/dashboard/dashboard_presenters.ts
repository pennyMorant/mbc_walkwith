import type {
  DashboardActionItem,
  DashboardHealthItem,
  DashboardMetric,
  DashboardRecentContent
} from "@mbc/api-contracts";

import { formatAdminDateTime } from "@/core/i18n/date_time";
import type { AppLocale } from "@/core/i18n/i18n";
import type { AdminStatusTone } from "@/core/ui/AdminStatusBadge.vue";

import { lifeLabel } from "../life-posts/life_post_presenters";
import { sermonLabel } from "../sermons/sermon_presenters";

type Translate = (key: string) => string;

export function formatDashboardMetricValue(
  metric: DashboardMetric,
  locale: string
) {
  if (metric.format === "currency" && metric.currency) {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: metric.currency,
      maximumFractionDigits: 2
    }).format(metric.value / 100);
  }
  return new Intl.NumberFormat(locale).format(metric.value);
}

/**
 * The totals under today's work: the backend's metrics, without one that
 * today's work already lists and without zeros, which only add noise.
 */
export function dashboardTotals(
  metrics: DashboardMetric[],
  actionItems: DashboardActionItem[]
) {
  const inTodaysWork = new Set(actionItems.map((item) => item.id));
  return metrics.filter(
    (metric) => metric.value > 0 && !inTodaysWork.has(metric.id)
  );
}

export function formatDashboardCount(value: number, locale: string) {
  return new Intl.NumberFormat(locale).format(value);
}

export function formatDashboardTimestamp(value: string, locale: AppLocale) {
  return formatAdminDateTime(value, locale);
}

/** A recent item's status, named the way its own page names it. */
export function dashboardRecentStatusLabel(
  t: Translate,
  item: Pick<DashboardRecentContent, "resourceType" | "status">
) {
  return item.resourceType === "sermon"
    ? sermonLabel(t, "status", item.status)
    : lifeLabel(t, "status", item.status);
}

/** When the system status was read: "As of {time}" in the admin's language. */
export function dashboardHealthAsOf(value: string, t: Translate, locale: AppLocale) {
  return t("dashboard.health.asOf").replace(
    "{time}",
    formatDashboardTimestamp(value, locale)
  );
}

/** The page title greets the admin by the time of day. */
export function dashboardGreetingKey(hour: number) {
  if (hour < 12) return "dashboard.greeting.morning";
  if (hour < 18) return "dashboard.greeting.afternoon";
  return "dashboard.greeting.evening";
}

/** Today in full ("Thursday, December 24, 2026") in the admin's language. */
export function formatDashboardToday(date: Date, locale: string) {
  return new Intl.DateTimeFormat(locale, {
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "long"
  }).format(date);
}

/** A recent item's status badge: published reads as done, review as waiting. */
export function dashboardRecentStatusTone(status: string): AdminStatusTone {
  if (status === "published") return "success";
  if (status === "needs_review") return "warning";
  if (status === "failed") return "danger";
  return "neutral";
}

/** A work item or health check that needs attention shows it; others stay quiet. */
export function dashboardAttentionTone(
  tone: DashboardActionItem["tone"] | DashboardHealthItem["status"]
): AdminStatusTone {
  if (tone === "error") return "danger";
  if (tone === "warning") return "warning";
  if (tone === "healthy" || tone === "success") return "success";
  return "neutral";
}

/** The line icon for a work item. */
export function dashboardQueueIcon(id: string) {
  if (id === "pending_prayers") return "mdi-hands-pray";
  if (id === "failed_jobs") return "mdi-alert-circle-outline";
  return "mdi-clipboard-text-outline";
}

/** The line icon for a health check. */
export function dashboardHealthIcon(id: string) {
  return id === "failed_jobs" ? "mdi-alert-circle-outline" : "mdi-progress-clock";
}
