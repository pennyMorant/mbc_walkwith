import type {
  AdminUser,
  CareRequestUpdateRequest
} from "@mbc/api-contracts";
import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";

import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import {
  careFollowUpAudits,
  careRequestSubmitAudit,
  careRequestUpdateAudit
} from "../src/modules/care/care_audit.js";
import { InMemoryCareRepository } from "../src/modules/care/in_memory_care.repository.js";
import type { CareRepository } from "../src/modules/care/care.repository.js";
import { CareService } from "../src/modules/care/care.service.js";
import { clientRequest } from "../src/shared/idempotency/client_request.js";

describe("care service concurrency", () => {
  it("rejects stale request and follow-up writes by version", async () => {
    const audit = new InMemoryAuditRepository();
    const repository = new InMemoryCareRepository(audit);
    const created = await createCareRequest(repository);

    expect(
      await repository.update(created.id, { status: "in_progress" }, 0, (change) =>
        careRequestUpdateAudit(ownerActor.id, change)
      )
    ).toBeNull();
    expect((await repository.getById(created.id))?.status).toBe("submitted");

    expect(
      await repository.createFollowUp(
        {
          careRequestId: created.id,
          authorAdminUserId: ownerActor.id,
          authorName: ownerActor.name,
          note: "This stale follow-up must not be written.",
          clientRequest: clientRequest(randomUUID(), {})
        },
        0,
        { status: "in_progress" },
        (attempt) => careFollowUpAudits(ownerActor.id, attempt)
      )
    ).toBeNull();
    expect(await repository.listFollowUps(created.id)).toEqual([]);
    // A stale write is no change, so it writes no audit row.
    expect(audit.logs.map((log) => log.action)).toEqual([
      "care.request.submit"
    ]);
  });

  it("returns canonical conflict evidence after a concurrent update", async () => {
    const base = new InMemoryCareRepository(new InMemoryAuditRepository());
    const created = await createCareRequest(base);
    const repository = repositoryWithConcurrentUpdate(base, {
      status: "in_progress"
    });
    const service = new CareService(repository, adminDirectory, endOfToday);

    await expect(
      service.updateForAdmin(created.id, { status: "resolved" }, ownerActor)
    ).rejects.toMatchObject({
      code: "care_request_state_conflict",
      statusCode: 409,
      evidence: {
        careRequestId: created.id,
        status: "in_progress",
        privacyLevel: "pastoral_only",
        version: 2
      }
    });
  });

  it("rechecks privacy before exposing conflict evidence", async () => {
    const base = new InMemoryCareRepository(new InMemoryAuditRepository());
    const created = await createCareRequest(base);
    const repository = repositoryWithConcurrentUpdate(base, {
      privacyLevel: "admin_restricted"
    });
    const service = new CareService(repository, adminDirectory, endOfToday);

    await expect(
      service.updateForAdmin(created.id, { status: "resolved" }, pastorActor)
    ).rejects.toMatchObject({
      code: "care_privacy_denied",
      statusCode: 403,
      evidence: { careRequestId: created.id }
    });
  });
});

async function createCareRequest(repository: InMemoryCareRepository) {
  const { value } = await repository.create(
    {
      userId: "member-care",
      memberDisplayName: "Care Member",
      memberEmail: "care-member@example.com",
      title: "Care request",
      body: "Please ask a pastor to follow up.",
      privacyLevel: "pastoral_only",
      clientRequest: clientRequest(randomUUID(), {})
    },
    careRequestSubmitAudit
  );
  return value;
}

function repositoryWithConcurrentUpdate(
  base: InMemoryCareRepository,
  concurrentUpdate: CareRequestUpdateRequest
): CareRepository {
  return {
    list: base.list.bind(base),
    listForUser: base.listForUser.bind(base),
    countDue: base.countDue.bind(base),
    getById: base.getById.bind(base),
    create: base.create.bind(base),
    listFollowUps: base.listFollowUps.bind(base),
    createFollowUp: base.createFollowUp.bind(base),
    update: async (id, _input, expectedVersion, audit) => {
      await base.update(id, concurrentUpdate, expectedVersion, audit);
      return null;
    }
  };
}

const endOfToday = async () => new Date("2026-07-14T07:00:00.000Z");

const ownerActor = {
  id: "owner-admin",
  name: "Owner Admin",
  role: "owner"
} as const;

const pastorActor = {
  id: "pastor-admin",
  name: "Pastor Admin",
  role: "pastor"
} as const;

const adminDirectory = {
  async listActiveUsersWithPermission(): Promise<AdminUser[]> {
    return [];
  },
  async findActiveUserWithPermission(): Promise<AdminUser | null> {
    return null;
  }
};
