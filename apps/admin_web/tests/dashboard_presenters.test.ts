import { describe, expect, test } from "bun:test";

import {
  dashboardTotals,
  formatDashboardCount,
  formatDashboardMetricValue,
  formatDashboardTimestamp
} from "../src/features/dashboard/dashboard_presenters";

describe("dashboard presenters", () => {
  test("formats count and currency metrics from contract metadata", () => {
    expect(
      formatDashboardMetricValue(
        {
          id: "registrations",
          labelKey: "dashboard.metric.registrations",
          value: 1234,
          tone: "info",
          format: "count",
          currency: null,
          path: "/life-posts"
        },
        "en"
      )
    ).toBe("1,234");
    expect(
      formatDashboardMetricValue(
        {
          id: "giving",
          labelKey: "dashboard.metric.giving",
          value: 123456,
          tone: "success",
          format: "currency",
          currency: "USD",
          path: "/giving"
        },
        "en-US"
      )
    ).toBe("$1,234.56");
  });

  test("formats snapshot timestamps for the active locale", () => {
    expect(
      formatDashboardTimestamp("2026-07-13T12:00:00.000Z", "en")
    ).toContain("2026");
    expect(formatDashboardTimestamp("invalid", "en")).toBe("invalid");
    expect(formatDashboardCount(1234, "en-US")).toBe("1,234");
  });

  test("totals leave out today's work and zeros", () => {
    const metric = (id: string, value: number) => ({
      id,
      labelKey: `dashboard.metric.${id}`,
      value,
      tone: "primary" as const,
      format: "count" as const,
      currency: null,
      path: null
    });
    const metrics = [
      metric("published_sermons", 12),
      metric("draft_sermons", 0),
      metric("pending_prayers", 3),
      metric("failed_jobs", 0),
      metric("giving_year_total", 17500)
    ];
    const actionItems = [
      {
        id: "pending_prayers",
        labelKey: "dashboard.action.reviewPrayers",
        summaryKey: "dashboard.action.reviewPrayersSummary",
        count: 3,
        tone: "warning" as const,
        path: "/prayer"
      }
    ];

    expect(dashboardTotals(metrics, actionItems).map((item) => item.id)).toEqual([
      "published_sermons",
      "giving_year_total"
    ]);
    expect(dashboardTotals(metrics, []).map((item) => item.id)).toContain(
      "pending_prayers"
    );
  });
});
