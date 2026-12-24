import type {
  DashboardActionItem,
  DashboardMetric,
  DashboardRecentContent
} from "@mbc/api-contracts";

import { formatAdminDateTime } from "@/core/i18n/date_time";
import type { AppLocale } from "@/core/i18n/i18n";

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
