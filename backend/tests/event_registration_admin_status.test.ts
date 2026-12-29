import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";

import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import { InMemoryLifePostRepository } from "../src/modules/life/in-memory-life-post.repository.js";
import { LifeEventRegistrationService } from "../src/modules/life/life_event_registration.service.js";
import type { LifePostRepository } from "../src/modules/life/life-post.repository.js";
import { PostgresLifePostRepository } from "../src/modules/life/postgres-life-post.repository.js";
import { createDbFromConnectionString } from "../src/shared/db/client.js";
import { createTestLifePost } from "./life_post_test_fixture.js";
import { testNotificationOutbox } from "./notification_outbox_test_support.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const repositories: { mode: string; create: () => LifePostRepository }[] = [
  {
    mode: "in memory",
    create: () =>
      new InMemoryLifePostRepository(
        new InMemoryAuditRepository(),
        testNotificationOutbox()
      )
  }
];
if (testDatabaseUrl) {
  repositories.push({
    mode: "in Postgres",
    create: () =>
      new PostgresLifePostRepository(
        createDbFromConnectionString(testDatabaseUrl)
      )
  });
}

describe.each(repositories)("admin registration status $mode", ({ create }) => {
  it("refuses to reactivate a cancelled registration of a member who registered again", async () => {
    const { repository, service, postId } = await fixture(create(), {
      capacity: 10,
      maxPartySize: 5
    });
    const userId = `member-${randomUUID()}`;
    const cancelled = await registration(repository, postId, 1, userId);
    await repository.cancelRegistration(postId, userId);
    const active = await registration(repository, postId, 2, userId);

    for (const status of ["confirmed", "checked_in"] as const) {
      await expect(
        service.updateRegistration(postId, cancelled.id, { status }, null)
      ).rejects.toMatchObject({
        code: "registration_already_exists",
        statusCode: 409,
        nextAction: "refresh",
        evidence: { lifePostId: postId, registrationId: active.id }
      });
    }
    await expect(
      repository.getRegistrationById(postId, cancelled.id)
    ).resolves.toMatchObject({ status: "cancelled" });

    // Once the newer one is cancelled, the older can be confirmed again.
    await service.updateRegistration(
      postId,
      active.id,
      { status: "cancelled" },
      null
    );
    await expect(
      service.updateRegistration(
        postId,
        cancelled.id,
        { status: "confirmed" },
        null
      )
    ).resolves.toMatchObject({ status: "confirmed" });
  });

  it.each(["checked_in", "absent", "cancelled"] as const)(
    "sets a party over a lowered maximum and capacity to %s",
    async (status) => {
      const { repository, service, postId } = await fixture(create(), {
        capacity: 4,
        maxPartySize: 3
      });
      const { id } = await registration(repository, postId, 5);

      await expect(
        service.updateRegistration(postId, id, { status }, null)
      ).resolves.toMatchObject({ status, partySize: 5 });
    }
  );

  it("still checks a new party size and a party that takes spots again", async () => {
    const { repository, service, postId } = await fixture(create(), {
      capacity: 6,
      maxPartySize: 5
    });
    const first = await registration(repository, postId, 4);
    const second = await registration(repository, postId, 2);

    await expect(
      service.updateRegistration(postId, first.id, { partySize: 6 }, null)
    ).rejects.toMatchObject({ code: "event_party_size_invalid" });
    await expect(
      service.updateRegistration(postId, first.id, { partySize: 5 }, null)
    ).rejects.toMatchObject({ code: "event_capacity_full" });

    await service.updateRegistration(
      postId,
      second.id,
      { status: "absent" },
      null
    );
    await registration(repository, postId, 2);
    await expect(
      service.updateRegistration(
        postId,
        second.id,
        { status: "confirmed" },
        null
      )
    ).rejects.toMatchObject({ code: "event_capacity_full" });
  });

  it("lets a party over capacity get smaller", async () => {
    const { repository, service, postId } = await fixture(create(), {
      capacity: 3,
      maxPartySize: 5
    });
    const { id } = await registration(repository, postId, 5);

    await expect(
      service.updateRegistration(postId, id, { partySize: 4 }, null)
    ).resolves.toMatchObject({ partySize: 4 });
  });
});

async function fixture(
  repository: LifePostRepository,
  { capacity, maxPartySize }: { capacity: number; maxPartySize: number }
) {
  const post = await createTestLifePost(
    repository,
    {
      type: "fellowship",
      title: `Admin status ${randomUUID()}`,
      body: "Verifies admin registration status changes.",
      meta: "",
      location: "",
      iconName: "event",
      startsAt: null,
      endsAt: null,
      visibility: "members",
      sourceLocale: "zh-Hans",
      sort: 0,
      ctaLabel: null,
      ctaUrl: null,
      registrationEnabled: true,
      registrationCapacity: capacity,
      registrationDeadline: null,
      registrationAllowCancellation: true,
      registrationMaxPartySize: maxPartySize,
      status: "published"
    }
  );
  return {
    repository,
    service: new LifeEventRegistrationService(repository),
    postId: post.id
  };
}

/** A row as an earlier, higher maximum or capacity accepted it. */
function registration(
  repository: LifePostRepository,
  lifePostId: string,
  partySize: number,
  userId: string | null = null
) {
  return repository.createRegistration({
    lifePostId,
    userId,
    attendeeName: "Status Attendee",
    attendeeEmail: null,
    partySize,
    note: ""
  });
}
