import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";

import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import { InMemoryCareRepository } from "../src/modules/care/in_memory_care.repository.js";
import { InMemoryNewcomerRepository } from "../src/modules/newcomers/in-memory-newcomer.repository.js";
import { InMemoryPrayerRepository } from "../src/modules/prayer/in-memory-prayer.repository.js";
import { clientRequest } from "../src/shared/idempotency/client_request.js";
import { auditedByTest } from "./list_pages_test_support.js";
import { testNotificationOutbox } from "./notification_outbox_test_support.js";

const audit = () => new InMemoryAuditRepository();
const person = { displayName: "Synthetic Guest", email: null, phone: null };

/**
 * Two copies of one submission in flight at once make one record in mock
 * mode as they do in Postgres: the second finds the first before the
 * first's audit row is written.
 */
describe("member submissions sent twice at once", () => {
  it.each([
    {
      name: "care request",
      create: () => {
        const repository = new InMemoryCareRepository(audit());
        const input = {
          userId: "member",
          memberDisplayName: "Synthetic Member",
          memberEmail: "member@example.com",
          title: "Synthetic",
          body: "Synthetic care body.",
          privacyLevel: "pastoral_only" as const,
          clientRequest: clientRequest(randomUUID(), {})
        };
        return () => repository.create(input, auditedByTest);
      }
    },
    {
      name: "newcomer form",
      create: () => {
        const repository = new InMemoryNewcomerRepository(audit());
        const input = {
          ...person,
          externalUserId: null,
          preferredLanguage: "en",
          source: "",
          interest: "",
          clientRequest: clientRequest(randomUUID(), {})
        };
        return () => repository.create(input, auditedByTest);
      }
    },
    {
      name: "prayer request",
      create: () => {
        const repository = new InMemoryPrayerRepository(
          audit(),
          testNotificationOutbox()
        );
        const input = {
          authorUserId: null,
          title: "Synthetic",
          body: "Synthetic prayer body.",
          visibility: "public" as const,
          groupId: null,
          submitterName: "Synthetic Guest",
          submitterEmail: null,
          clientRequest: clientRequest(randomUUID(), {})
        };
        return () => repository.create(input, auditedByTest);
      }
    }
  ])("$name", async ({ create }) => {
    const send = create();
    const [first, second] = await Promise.all([send(), send()]);
    expect([first.status, second.status]).toEqual(["created", "earlier"]);
    expect(second.value.id).toBe(first.value.id);
  });
});
