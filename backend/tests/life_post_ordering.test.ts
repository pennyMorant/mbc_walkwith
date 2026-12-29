import { describe, expect, it } from "vitest";

import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import { InMemoryLifePostRepository } from "../src/modules/life/in-memory-life-post.repository.js";
import { createTestLifePost } from "./life_post_test_fixture.js";
import { testNotificationOutbox } from "./notification_outbox_test_support.js";

describe("life post ordering", () => {
  it("includes a point event at the range start", async () => {
    const repository = new InMemoryLifePostRepository(
      new InMemoryAuditRepository(),
      testNotificationOutbox()
    );
    const post = await createTestLifePost(repository, {
      type: "announcement",
      title: "Month boundary",
      body: "Visible at the first instant of the selected month.",
      meta: "",
      location: "",
      iconName: "event",
      startsAt: "2099-08-01T00:00:00.000Z",
      endsAt: null,
      visibility: "private",
      sourceLocale: "zh-Hans",
      sort: 0,
      ctaLabel: null,
      ctaUrl: null,
      registrationEnabled: false,
      registrationCapacity: null,
      registrationDeadline: null,
      registrationAllowCancellation: true,
      registrationMaxPartySize: 1,
      status: "draft"
    });

    const included = await repository.list({
      limit: 20,
      from: "2099-08-01T00:00:00.000Z",
      to: "2099-09-01T00:00:00.000Z"
    });
    const excluded = await repository.list({
      limit: 20,
      from: "2099-07-01T00:00:00.000Z",
      to: "2099-08-01T00:00:00.000Z"
    });

    expect(included.items.map((item) => item.id)).toContain(post.id);
    expect(excluded.items.map((item) => item.id)).not.toContain(post.id);
  });

  it("selects the nearest upcoming posts before applying the limit", async () => {
    const repository = new InMemoryLifePostRepository(
      new InMemoryAuditRepository(),
      testNotificationOutbox()
    );
    const created = [];
    for (let day = 1; day <= 13; day += 1) {
      created.push(
        await createTestLifePost(repository, {
          type: "announcement",
          title: `Event ${day}`,
          body: "Ordering fixture",
          meta: "",
          location: "",
          iconName: "event",
          startsAt: `2099-07-${String(day).padStart(2, "0")}T18:00:00.000Z`,
          endsAt: `2099-07-${String(day).padStart(2, "0")}T20:00:00.000Z`,
          visibility: "private",
          sourceLocale: "zh-Hans",
          sort: 13 - day,
          ctaLabel: null,
          ctaUrl: null,
          registrationEnabled: false,
          registrationCapacity: null,
          registrationDeadline: null,
          registrationAllowCancellation: true,
          registrationMaxPartySize: 1,
          status: "draft"
        })
      );
    }

    const listed = await repository.list({
      limit: 12,
      type: "announcement",
      visibility: "private",
      status: "draft",
      sort: "starts_at_asc",
      from: "2099-07-01T00:00:00.000Z"
    });

    expect(listed.items.map((post) => post.id)).toEqual(
      created.slice(0, 12).map((post) => post.id)
    );
    expect(listed.items.map((post) => post.id)).not.toContain(created[12]?.id);
  });
});
