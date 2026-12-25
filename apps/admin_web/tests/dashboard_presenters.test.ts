import { describe, expect, test } from "bun:test";

import { lifeMessages } from "../src/core/i18n/life_messages";
import { sermonMessages } from "../src/core/i18n/sermon_messages";
import {
  dashboardAttentionTone,
  dashboardGreetingKey,
  dashboardHealthAsOf,
  dashboardRecentStatusLabel,
  dashboardRecentStatusTone,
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
  test("recent items name their status the way their own page does", () => {
    const zh = (key: string) =>
      sermonMessages["zh-Hans"][key] ?? lifeMessages["zh-Hans"][key] ?? key;

    expect(
      dashboardRecentStatusLabel(zh, { resourceType: "sermon", status: "processing" })
    ).toBe("处理中");
    expect(
      dashboardRecentStatusLabel(zh, { resourceType: "life_post", status: "needs_review" })
    ).toBe("待审核");
  });

  test("status badges take their tone from the presenter, not the template", () => {
    expect(dashboardRecentStatusTone("published")).toBe("success");
    expect(dashboardRecentStatusTone("needs_review")).toBe("warning");
    expect(dashboardRecentStatusTone("failed")).toBe("danger");
    expect(dashboardRecentStatusTone("draft")).toBe("neutral");
    expect(dashboardAttentionTone("error")).toBe("danger");
    expect(dashboardAttentionTone("warning")).toBe("warning");
    expect(dashboardAttentionTone("healthy")).toBe("success");
    expect(dashboardAttentionTone("primary")).toBe("neutral");
  });

  test("greets by the time of day", () => {
    expect(dashboardGreetingKey(9)).toBe("dashboard.greeting.morning");
    expect(dashboardGreetingKey(12)).toBe("dashboard.greeting.afternoon");
    expect(dashboardGreetingKey(18)).toBe("dashboard.greeting.evening");
  });

  test("system status says when it was read, in plain words", () => {
    const t = (key: string) => (key === "dashboard.health.asOf" ? "截至 {time}" : key);
    expect(dashboardHealthAsOf("2026-05-10T17:00:00.000Z", t, "zh-Hans")).toBe(
      `截至 ${formatDashboardTimestamp("2026-05-10T17:00:00.000Z", "zh-Hans")}`
    );
  });
});

const dashboardSource = (path: string) =>
  Bun.file(new URL(`../src/features/dashboard/${path}`, import.meta.url)).text();

describe("dashboard layout", () => {
  test("quick actions share one quiet style and do not repeat the header's action", async () => {
    const [page, actions] = await Promise.all([
      dashboardSource("pages/DashboardPage.vue"),
      dashboardSource("components/DashboardQuickActions.vue")
    ]);
    const header = page.match(/<AdminPageHeader[\s\S]*?<\/AdminPageHeader>/)?.[0] ?? "";

    expect(actions).not.toMatch(/dashboard-action--/);
    expect(actions).not.toContain("tone");
    expect(actions).not.toMatch(/background: rgba\(var\(--v-theme-(primary|info|secondary|warning)\)/);
    expect(page).not.toContain('path: "/life-posts"');
    expect(page).not.toContain("dashboard.action.event");
    expect(header).toContain('t("dashboard.newLifePost")');
    // The New actions land on their page's create drawer.
    expect(page).toContain('adminCreatePath("/sermons")');
    expect(page).toContain("adminCreatePath('/life-posts')");
    expect(page).toContain('adminCreatePath("/members")');
  });

  test("the recent list keeps its own height beside the right column", async () => {
    const [page, recent, health] = await Promise.all([
      dashboardSource("pages/DashboardPage.vue"),
      dashboardSource("components/DashboardRecentContent.vue"),
      dashboardSource("components/DashboardSystemHealth.vue")
    ]);

    expect(page).toContain('class="dashboard-page__columns"');
    expect(page).toMatch(/\.dashboard-page__columns \{[^}]*align-items: start/);
    expect(recent).not.toContain("h-100");
    expect(health).not.toContain("h-100");
    expect(health).not.toContain("dashboard.dataSnapshot");
    expect(recent).not.toContain("t(item.status)");
  });
});
