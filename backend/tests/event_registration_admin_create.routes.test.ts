import { eventRegistrationSchema } from "@mbc/api-contracts";
import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";

import { expectResponseData } from "./contract_assertions.js";
import {
  actionAuditRows,
  publishEvent,
  registrationRows,
  type TestApp
} from "./event_registration_route_helpers.js";
import { buildTestApp, login } from "./route_test_harness.js";

/**
 * An offline registration an admin enters carries the form submission's
 * clientRequestId: sending it again after a lost answer returns the
 * registration it created instead of adding a second one.
 */
describe("admin offline registration create", () => {
  it("answers a retried submission with the registration it created, once and audited once", async () => {
    const { app, close, accessToken, postId } = await eventFixture(2);
    const walkIn = {
      clientRequestId: randomUUID(),
      attendeeName: "Walk-in Guest",
      attendeeEmail: "walk-in@example.com",
      partySize: 2,
      note: "Came with a friend."
    };

    const first = await create(app, accessToken, postId, walkIn);
    expect(first.statusCode).toBe(200);
    const created = expectResponseData(
      first,
      eventRegistrationSchema,
      "admin registration create"
    );
    // The first submission took the last spots; its retry is not checked
    // against the event again.
    const retried = await create(app, accessToken, postId, {
      ...walkIn,
      attendeeName: "  Walk-in Guest  "
    });
    expect(retried.statusCode).toBe(200);
    expect(
      expectResponseData(retried, eventRegistrationSchema, "admin retry")
    ).toEqual(created);

    expect(await registrationRows(app, accessToken, postId)).toHaveLength(1);
    expect(await createAudits(app, accessToken)).toHaveLength(1);
    await close();
  });

  it("refuses the same submission id with other details and keeps the registration", async () => {
    const { app, close, accessToken, postId } = await eventFixture(10);
    const clientRequestId = randomUUID();
    const first = await create(app, accessToken, postId, {
      clientRequestId,
      attendeeName: "Phone Guest",
      partySize: 1
    });
    expect(first.statusCode).toBe(200);
    const created = expectResponseData(
      first,
      eventRegistrationSchema,
      "admin registration create"
    );

    for (const changed of [
      { attendeeName: "Another Guest", partySize: 1 },
      { attendeeName: "Phone Guest", partySize: 2 },
      { attendeeName: "Phone Guest", partySize: 1, note: "Needs a seat." },
      {
        attendeeName: "Phone Guest",
        attendeeEmail: "phone@example.com",
        partySize: 1
      }
    ]) {
      const refused = await create(app, accessToken, postId, {
        clientRequestId,
        ...changed
      });
      expect(refused.statusCode, JSON.stringify(changed)).toBe(409);
      expect(refused.json().error).toMatchObject({
        code: "idempotency_conflict",
        category: "state_conflict",
        retryable: false,
        nextAction: "refresh",
        evidence: { lifePostId: postId, registrationId: created.id }
      });
    }

    expect(await registrationRows(app, accessToken, postId)).toEqual([
      expect.objectContaining({ id: created.id, attendeeName: "Phone Guest" })
    ]);
    expect(await createAudits(app, accessToken)).toHaveLength(1);
    await close();
  });

  it("answers a retry with the registration as an admin changed it since", async () => {
    const { app, close, accessToken, postId } = await eventFixture(10);
    const walkIn = {
      clientRequestId: randomUUID(),
      attendeeName: "Walk-in Guest",
      partySize: 1
    };
    const created = expectResponseData(
      await create(app, accessToken, postId, walkIn),
      eventRegistrationSchema,
      "admin registration create"
    );
    const update = await app.inject({
      method: "PATCH",
      url: `/v1/admin/life-posts/${postId}/registrations/${created.id}`,
      headers: { authorization: `Bearer ${accessToken}` },
      payload: { partySize: 3, note: "Brought family." }
    });
    expect(update.statusCode).toBe(200);

    // The retry asks for what the first submission asked for, not for what
    // the registration now holds.
    const retried = await create(app, accessToken, postId, walkIn);
    expect(retried.statusCode).toBe(200);
    expect(
      expectResponseData(retried, eventRegistrationSchema, "admin retry")
    ).toMatchObject({ id: created.id, partySize: 3, note: "Brought family." });
    expect(await registrationRows(app, accessToken, postId)).toHaveLength(1);
    await close();
  });

  it("adds a registration for each new submission and requires the submission id", async () => {
    const { app, close, accessToken, postId } = await eventFixture(10);
    const guest = { attendeeName: "Walk-in Guest", partySize: 1 };

    for (const clientRequestId of [randomUUID(), randomUUID()]) {
      const response = await create(app, accessToken, postId, {
        clientRequestId,
        ...guest
      });
      expect(response.statusCode).toBe(200);
    }
    for (const clientRequestId of [undefined, "not-a-uuid"]) {
      const response = await create(app, accessToken, postId, {
        clientRequestId,
        ...guest
      });
      expect(response.statusCode).toBe(400);
      expect(response.json().error).toMatchObject({
        code: "validation_failed"
      });
    }

    expect(await registrationRows(app, accessToken, postId)).toHaveLength(2);
    expect(await createAudits(app, accessToken)).toHaveLength(2);
    await close();
  });
});

async function eventFixture(registrationCapacity: number) {
  const harness = await buildTestApp();
  const { accessToken } = await login(harness.app);
  const published = await publishEvent(harness.app, accessToken, {
    title: "Offline Registration Event",
    registrationCapacity,
    registrationMaxPartySize: 3
  });
  return {
    app: harness.app,
    close: harness.close,
    accessToken,
    postId: published.id
  };
}

function create(
  app: TestApp,
  accessToken: string,
  postId: string,
  payload: Record<string, unknown>
) {
  return app.inject({
    method: "POST",
    url: `/v1/admin/life-posts/${postId}/registrations`,
    headers: { authorization: `Bearer ${accessToken}` },
    payload
  });
}

function createAudits(app: TestApp, accessToken: string) {
  return actionAuditRows(
    app,
    accessToken,
    "life_post.registration.create",
    "event_registration"
  );
}
