import type { NotificationDeliveryTask } from "@mbc/api-contracts";
import { describe, expect, test } from "bun:test";

import { renderComponent } from "./support/render_vue";

const { default: NotificationDeliveryResults } = await import(
  "../src/features/notifications/components/NotificationDeliveryResults.vue"
);
const { default: JobPipelineReadinessCard } = await import(
  "../src/features/jobs/components/JobPipelineReadinessCard.vue"
);
const { useI18n } = await import("../src/core/i18n/i18n");
const {
  jobCheckTone,
  jobLifecycleTone,
  jobResourceLabel,
  jobStatusLabel,
  jobStatusTone,
  jobTypeLabel
} = await import("../src/features/jobs/job_presenters");
const { notificationPreferenceLabel } = await import(
  "../src/features/notifications/notification_presenters"
);

const delivery: NotificationDeliveryTask = {
  id: "delivery-1",
  messageId: null,
  type: "sermon_published",
  channel: "push",
  dedupeKey: "sermon:1",
  audience: "member_specific",
  preferenceKey: "sermonPublished",
  recipientUserIds: [],
  status: "queued",
  payload: { type: "sermon_published", title: "Sunday sermon", body: "Listen now", route: "/sermons/1" },
  recipientCount: 3,
  attempts: 0,
  providerEvidence: {},
  lastErrorCode: null,
  lastErrorMessage: null,
  nextAttemptAt: null,
  sentAt: null,
  failedAt: null,
  createdAt: "2026-05-10T10:00:00.000Z",
  updatedAt: "2026-05-10T10:00:00.000Z"
};

function render() {
  return renderComponent(NotificationDeliveryResults, {
    props: {
      deliveries: [delivery],
      pending: false,
      errorMessage: ""
    }
  });
}

describe("notification and job words", () => {
  test("names the notification type, status and audience", async () => {
    useI18n().setLocale("en");
    const html = await render();
    expect(html).toContain("Sermon published");
    expect(html).not.toContain("sermon_published");
    expect(html).toContain("Waiting to send");
    // A waiting delivery shows as an info status badge, its tone from the presenter.
    expect(html).toContain("admin-status-badge--info");
    expect(html).toContain("Chosen members");
    expect(html).not.toContain("/sermons/1");

    useI18n().setLocale("zh-Hant");
    const traditional = await render();
    expect(traditional).toContain("講道已發布");
    expect(traditional).toContain("等待傳送");
    useI18n().setLocale("en");
  });

  test("names job kinds, statuses, records and notification settings", () => {
    useI18n().setLocale("es");
    const t = useI18n().t;
    expect(jobTypeLabel(t, "transcript_import")).toBe("Importación de transcripción");
    expect(jobStatusLabel(t, "succeeded")).toBe("Hecho");
    expect(jobResourceLabel(t, { resourceType: "sermon" })).toBe("Sermón");
    expect(notificationPreferenceLabel(t, "weeklyBulletin")).toBe("Boletín semanal");
    useI18n().setLocale("en");
  });

  test("says when the job checks ran, in every admin language", async () => {
    const render = () =>
      renderComponent(JobPipelineReadinessCard, {
        props: {
          status: {
            ready: true,
            updatedAt: "2026-05-10T18:00:00.000Z",
            checks: [{ id: "store", label: "Data store", status: "ready", detail: "Ready" }]
          },
          pending: false,
          fetching: false,
          errorMessage: ""
        }
      });
    for (const [locale, words] of [
      ["en", "Checked "],
      ["es", "Comprobado: "],
      ["zh-Hans", "检查时间："],
      ["zh-Hant", "檢查時間："]
    ] as const) {
      useI18n().setLocale(locale);
      const html = await render();
      expect(html).toContain(words);
      expect(html).not.toContain("dashboard.lastUpdated");
    }
    useI18n().setLocale("en");
  });

  test("gives job statuses, checks and failures a badge tone", async () => {
    expect(jobStatusTone("queued")).toBe("info");
    expect(jobStatusTone("running")).toBe("warning");
    expect(jobStatusTone("succeeded")).toBe("success");
    expect(jobStatusTone("failed")).toBe("danger");
    expect(jobStatusTone("canceled")).toBe("neutral");
    expect(jobCheckTone("ready")).toBe("success");
    expect(jobCheckTone("warning")).toBe("warning");
    expect(jobCheckTone("blocked")).toBe("danger");
    expect(jobLifecycleTone("failed_recoverable")).toBe("warning");
    expect(jobLifecycleTone("failed_terminal")).toBe("danger");
    const html = await renderComponent(JobPipelineReadinessCard, {
      props: {
        status: {
          ready: false,
          updatedAt: "2026-05-10T18:00:00.000Z",
          checks: [{ id: "worker", label: "Worker", status: "blocked", detail: "Not running" }]
        },
        pending: false,
        fetching: false,
        errorMessage: ""
      }
    });
    expect(html).toContain("admin-status-badge--warning");
    expect(html).toContain("admin-status-badge--danger");
  });
});
