import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";

import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import {
  auditRowsFor,
  idempotencyConflict
} from "./client_request_test_helpers.js";
import {
  peopleCreates,
  type Json,
  type Parents,
  type PeopleCreate
} from "./people_client_request_creates.js";
import { buildTestApp, login, loginMember } from "./route_test_harness.js";

afterEach(() => {
  vi.restoreAllMocks();
});

/**
 * Each create carries the form submission's clientRequestId: sending it
 * again after a lost answer returns the record it created instead of
 * creating a second one, or being refused for overlapping the first.
 */
describe.each(peopleCreates)("creating $what", (create) => {
  it("answers a repeated submission with the record it created, once and audited once", async () => {
    const admin = await adminApp();
    const clientRequestId = randomUUID();
    const request = { clientRequestId, ...create.request(admin.parents, 1) };
    const before = await admin.ids(create);

    const first = await admin.create(create, request);
    expect(first.statusCode).toBe(200);
    expect(first.body).not.toContain("clientRequest");
    const again = await admin.create(create, {
      ...request,
      ...create.respelled,
      clientRequestId: clientRequestId.toUpperCase()
    });
    expect(again.statusCode, again.body).toBe(200);
    expect(again.json().data).toEqual(first.json().data);

    const { id } = first.json().data as { id: string };
    expect(await admin.ids(create)).toEqual([...before, id].sort());
    const audits = await admin.audits(create);
    expect(audits.filter((row) => row.resourceId === id)).toHaveLength(1);
    expect(audits).toHaveLength(before.length + 1);
    expect(JSON.stringify(audits)).not.toContain(clientRequestId);
    expect(JSON.stringify(audits)).not.toContain("clientRequest");
    await admin.close();
  });

  it("creates one record for copies in flight at once", async () => {
    const admin = await adminApp();
    const request = {
      clientRequestId: randomUUID(),
      ...create.request(admin.parents, 1)
    };
    const before = await admin.ids(create);

    const answers = await Promise.all(
      Array.from({ length: 4 }, () => admin.create(create, request))
    );

    expect(answers.map((answer) => answer.statusCode)).toEqual([
      200, 200, 200, 200
    ]);
    const ids = new Set(answers.map((answer) => answer.json().data.id));
    expect(ids.size).toBe(1);
    expect(await admin.ids(create)).toHaveLength(before.length + 1);
    expect(await admin.audits(create)).toHaveLength(before.length + 1);
    await admin.close();
  });

  it("refuses the same id with other details, and a missing one", async () => {
    const admin = await adminApp();
    const details = create.request(admin.parents, 1);
    const request = { clientRequestId: randomUUID(), ...details };
    const { id } = (await admin.create(create, request)).json().data;
    const created = await admin.ids(create);

    const refused = await admin.create(create, { ...request, ...create.change });
    expect(refused.statusCode).toBe(409);
    expect(refused.json().error).toMatchObject(
      idempotencyConflict(create.evidence(id, admin.parents))
    );
    for (const clientRequestId of [undefined, "not-a-uuid"]) {
      const invalid = await admin.create(create, {
        ...create.request(admin.parents, 2),
        clientRequestId
      });
      expect(invalid.statusCode).toBe(400);
      expect(invalid.json().error).toMatchObject({ code: "validation_failed" });
    }
    expect(await admin.ids(create)).toEqual(created);

    const next = await admin.create(create, {
      clientRequestId: randomUUID(),
      ...create.request(admin.parents, 2)
    });
    expect(next.statusCode).toBe(200);
    expect(await admin.ids(create)).toHaveLength(created.length + 1);
    await admin.close();
  });

  it("creates the record on the retry of a request whose audit failed", async () => {
    const admin = await adminApp();
    const request = {
      clientRequestId: randomUUID(),
      ...create.request(admin.parents, 1)
    };
    const before = await admin.ids(create);
    const write = vi
      .spyOn(InMemoryAuditRepository.prototype, "recordAll")
      .mockRejectedValueOnce(new Error("audit store unavailable"));
    expect((await admin.create(create, request)).statusCode).toBe(500);
    write.mockRestore();
    expect(await admin.ids(create)).toEqual(before);

    expect((await admin.create(create, request)).statusCode).toBe(200);
    expect((await admin.create(create, request)).statusCode).toBe(200);
    expect(await admin.ids(create)).toHaveLength(before.length + 1);
    expect(await admin.audits(create)).toHaveLength(before.length + 1);
    await admin.close();
  });
});

describe("a submission id", () => {
  it("is unique within the course, not among all lessons", async () => {
    const admin = await adminApp();
    const clientRequestId = randomUUID();
    const other = (
      await admin.post("courses", {
        clientRequestId: randomUUID(),
        title: "Other course"
      })
    ).json().data.id as string;
    const [left, right] = await Promise.all(
      [admin.parents.courseId, other].map((courseId) =>
        admin.post(`courses/${courseId}/lessons`, {
          clientRequestId,
          title: "Synthetic lesson"
        })
      )
    );
    expect(left!.statusCode).toBe(200);
    expect(right!.statusCode).toBe(200);
    expect(left!.json().data.id).not.toBe(right!.json().data.id);
    await admin.close();
  });

  it("gets the assignment again after its journey was paused", async () => {
    const admin = await adminApp();
    const { journeyId, memberId } = admin.parents;
    const assign = (clientRequestId: string) =>
      admin.post("discipleship/assignments", {
        clientRequestId,
        journeyId,
        userId: memberId,
        sourceType: "member"
      });
    const clientRequestId = randomUUID();
    const first = await assign(clientRequestId);
    const paused = await admin.app.inject({
      method: "PATCH",
      url: `/v1/admin/discipleship/journeys/${journeyId}`,
      headers: admin.headers,
      payload: { status: "paused" }
    });
    expect(paused.statusCode).toBe(200);

    const again = await assign(clientRequestId);
    expect(again.statusCode).toBe(200);
    expect(again.json().data).toEqual(first.json().data);
    expect((await assign(randomUUID())).statusCode).toBe(409);
    await admin.close();
  });

  it("makes a member's own availability safe to send again", async () => {
    const admin = await adminApp();
    const clientRequestId = randomUUID();
    const send = (change: Json = {}) =>
      admin.app.inject({
        method: "POST",
        url: "/v1/me/serving-availability",
        headers: { authorization: `Bearer ${admin.memberToken}` },
        payload: {
          clientRequestId,
          startsAt: "2032-04-01T09:00:00.000Z",
          endsAt: "2032-04-01T11:00:00.000Z",
          status: "available",
          ...change
        }
      });
    const first = await send();
    expect(first.statusCode).toBe(200);
    const again = await send();
    expect(again.statusCode).toBe(200);
    expect(again.json().data).toEqual(first.json().data);

    const changed = await send({ note: "Another note" });
    expect(changed.statusCode).toBe(409);
    expect(changed.json().error).toMatchObject(
      idempotencyConflict({ recordId: first.json().data.id })
    );
    // Another submission for the same time still overlaps the first.
    const overlapping = await send({ clientRequestId: randomUUID() });
    expect(overlapping.json().error.code).toBe("serving_availability_conflict");
    expect((await send({ clientRequestId: undefined })).statusCode).toBe(400);
    await admin.close();
  });
});

async function adminApp() {
  const { app, close } = await buildTestApp();
  const { accessToken } = await login(app);
  const headers = { authorization: `Bearer ${accessToken}` };
  const member = await loginMember(app, {
    email: "synthetic-retry@example.com",
    displayName: "Synthetic Retry Member"
  });
  const post = (path: string, payload: Json) =>
    app.inject({ method: "POST", url: `/v1/admin/${path}`, headers, payload });
  const make = async (path: string, payload: Json) =>
    (await post(path, { clientRequestId: randomUUID(), ...payload })).json()
      .data.id as string;
  const newcomer = await app.inject({
    method: "POST",
    url: "/v1/newcomers",
    payload: {
      clientRequestId: randomUUID(),
      displayName: "Synthetic Newcomer",
      email: "synthetic-newcomer@example.com"
    }
  });
  const teamId = await make("serving/teams", { name: "Parent team" });
  const parents: Parents = {
    memberId: member.memberId,
    newcomerId: newcomer.json().data.id,
    courseId: await make("courses", { title: "Parent course" }),
    journeyId: await make("discipleship/journeys", {
      title: "Parent journey",
      status: "active"
    }),
    groupId: await make("groups", { name: "Parent group" }),
    teamId,
    roleId: await make("serving/roles", { teamId, name: "Parent role" })
  };
  const audits = ({ action, resourceType }: PeopleCreate) =>
    auditRowsFor(app, accessToken, action, resourceType);
  // Seeded records have no audit row, so they are left out of the counts.
  const seeded = new Set<string>();
  const listed = async (create: PeopleCreate) => {
    const response = await app.inject({
      method: "GET",
      url: `/v1/admin/${create.path(parents)}?limit=100`,
      headers
    });
    expect(response.statusCode).toBe(200);
    const { data } = response.json() as {
      data: { id: string }[] | { items: { id: string }[] };
    };
    return (Array.isArray(data) ? data : data.items).map((item) => item.id);
  };
  for (const create of peopleCreates) {
    const audited = new Set(
      (await audits(create)).map((row) => row.resourceId)
    );
    for (const id of await listed(create)) {
      if (!audited.has(id)) seeded.add(id);
    }
  }
  return {
    app,
    close,
    headers,
    parents,
    post,
    audits,
    memberToken: member.accessToken,
    create: (create: PeopleCreate, request: Json) =>
      post(create.path(parents), request),
    ids: async (create: PeopleCreate) =>
      (await listed(create)).filter((id) => !seeded.has(id)).sort()
  };
}
