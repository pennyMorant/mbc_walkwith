import type { NotificationDeliveryTask } from "@mbc/api-contracts";
import { describe, expect, test } from "bun:test";

import { noFilters } from "./support/no_filters";
import { renderComponent } from "./support/render_vue";

const { default: NotificationDeliveryResults } = await import(
  "../src/features/notifications/components/NotificationDeliveryResults.vue"
);
const { useI18n } = await import("../src/core/i18n/i18n");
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
      filterState: noFilters(),
      pending: false,
      errorMessage: ""
    }
  });
}

describe("notification words", () => {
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

  test("names notification settings", () => {
    useI18n().setLocale("es");
    const t = useI18n().t;
    expect(notificationPreferenceLabel(t, "weeklyBulletin")).toBe("Boletín semanal");
    useI18n().setLocale("en");
  });
});
