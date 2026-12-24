import {
  careFollowUpListResponseSchema,
  careFollowUpSchema,
  careRequestSummarySchema
} from "@mbc/api-contracts";
import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";

import {
  auditRowsFor,
  idempotencyConflict
} from "./client_request_test_helpers.js";
import { expectResponseData } from "./contract_assertions.js";
import { buildTestApp, login, loginMember } from "./route_test_harness.js";

type TestApp = Awaited<ReturnType<typeof buildTestApp>>["app"];

/**
 * A follow-up an admin adds carries the form submission's clientRequestId:
 * sending it again after a lost answer returns the follow-up it added
 * instead of adding a second one, although the first one advanced the care
 * request's version.
 */
describe("admin care follow-up create", () => {
  it("answers a retried submission with the follow-up it added, once and audited once", async () => {
    const fixture = await careFixture();
    const submission = {
      clientRequestId: randomUUID(),
      note: "Called the member.",
      status: "completed",
      completedAt: "2026-07-10T18:00:00Z"
    };

    const first = await addFollowUp(fixture, fixture.careRequestId, submission);
    expect(first.statusCode).toBe(200);
    const added = expectResponseData(
      first,
      careFollowUpSchema,
      "admin follow-up create"
    );
    // The completed follow-up advanced the request; the retry is not
    // checked against the request's new version.
    expect(await careRequest(fixture)).toMatchObject({
      status: "in_progress",
      version: 2
    });
    const retried = await addFollowUp(fixture, fixture.careRequestId, {
      ...submission,
      note: "  Called the member.  ",
      completedAt: "2026-07-10T18:00:00.000Z"
    });
    expect(retried.statusCode).toBe(200);
    expect(
      expectResponseData(retried, careFollowUpSchema, "admin follow-up retry")
    ).toEqual(added);

    expect(await followUps(fixture)).toEqual([added]);
    expect(await careRequest(fixture)).toMatchObject({ version: 2 });
    expect(await audits(fixture, "care.follow_up.create")).toHaveLength(1);
    expect(
      await audits(fixture, "care.request.follow_up_advance", "care_request")
    ).toHaveLength(1);
    await fixture.close();
  });

  it("refuses the same submission id with another follow-up and changes nothing", async () => {
    const fixture = await careFixture();
    const clientRequestId = randomUUID();
    const added = expectResponseData(
      await addFollowUp(fixture, fixture.careRequestId, {
        clientRequestId,
        note: "Plan a visit.",
        status: "planned",
        plannedAt: "2026-07-12T18:00:00.000Z"
      }),
      careFollowUpSchema,
      "admin follow-up create"
    );

    for (const changed of [
      {
        note: "Plan a call.",
        status: "planned",
        plannedAt: "2026-07-12T18:00:00.000Z"
      },
      {
        note: "Plan a visit.",
        status: "planned",
        plannedAt: "2026-07-13T18:00:00.000Z"
      },
      { note: "Plan a visit.", status: "completed" }
    ]) {
      const refused = await addFollowUp(fixture, fixture.careRequestId, {
        clientRequestId,
        ...changed
      });
      expect(refused.statusCode, JSON.stringify(changed)).toBe(409);
      expect(refused.json().error).toMatchObject(
        idempotencyConflict({
          careRequestId: fixture.careRequestId,
          followUpId: added.id
        })
      );
    }

    expect(await followUps(fixture)).toEqual([added]);
    expect(await careRequest(fixture)).toMatchObject({
      status: "submitted",
      version: 1
    });
    expect(await audits(fixture, "care.follow_up.create")).toHaveLength(1);
    await fixture.close();
  });

  it("scopes the submission id to its care request and requires it", async () => {
    const fixture = await careFixture();
    const otherCareRequestId = await submitCareRequest(fixture);
    const clientRequestId = randomUUID();
    const followUp = { clientRequestId, note: "Prayed together." };

    const first = await addFollowUp(fixture, fixture.careRequestId, followUp);
    const other = await addFollowUp(fixture, otherCareRequestId, followUp);
    expect(first.statusCode).toBe(200);
    expect(other.statusCode).toBe(200);
    expect(other.json().data.id).not.toBe(first.json().data.id);
    expect(other.json().data.careRequestId).toBe(otherCareRequestId);
    for (const missing of [undefined, "not-a-uuid"]) {
      const response = await addFollowUp(fixture, fixture.careRequestId, {
        clientRequestId: missing,
        note: "No submission id."
      });
      expect(response.statusCode).toBe(400);
      expect(response.json().error).toMatchObject({ code: "validation_failed" });
    }

    expect(await followUps(fixture)).toHaveLength(1);
    expect(await audits(fixture, "care.follow_up.create")).toHaveLength(2);
    await fixture.close();
  });
});

type CareFixture = {
  app: TestApp;
  close: () => Promise<void>;
  adminToken: string;
  memberToken: string;
  careRequestId: string;
};

async function careFixture(): Promise<CareFixture> {
  const harness = await buildTestApp();
  const { accessToken: adminToken } = await login(harness.app);
  const member = await loginMember(harness.app, {
    email: "care-follow-up-retry@example.com",
    displayName: "Care Follow-up Member"
  });
  const fixture = {
    app: harness.app,
    close: harness.close,
    adminToken,
    memberToken: member.accessToken,
    careRequestId: ""
  };
  fixture.careRequestId = await submitCareRequest(fixture);
  return fixture;
}

async function submitCareRequest({ app, memberToken }: CareFixture) {
  return expectResponseData(
    await app.inject({
      method: "POST",
      url: "/v1/me/care-requests",
      headers: { authorization: `Bearer ${memberToken}` },
      payload: {
        clientRequestId: randomUUID(),
        title: "Synthetic care request",
        body: "Please call me this week.",
        privacyLevel: "pastoral_only"
      }
    }),
    careRequestSummarySchema,
    "member care request"
  ).id;
}

function addFollowUp(
  { app, adminToken }: CareFixture,
  careRequestId: string,
  payload: Record<string, unknown>
) {
  return app.inject({
    method: "POST",
    url: `/v1/admin/care-requests/${careRequestId}/follow-ups`,
    headers: { authorization: `Bearer ${adminToken}` },
    payload
  });
}

async function followUps({ app, adminToken, careRequestId }: CareFixture) {
  return expectResponseData(
    await app.inject({
      method: "GET",
      url: `/v1/admin/care-requests/${careRequestId}/follow-ups`,
      headers: { authorization: `Bearer ${adminToken}` }
    }),
    careFollowUpListResponseSchema,
    "admin follow-ups"
  ).items;
}

async function careRequest({ app, memberToken, careRequestId }: CareFixture) {
  return expectResponseData(
    await app.inject({
      method: "GET",
      url: `/v1/me/care-requests/${careRequestId}`,
      headers: { authorization: `Bearer ${memberToken}` }
    }),
    careRequestSummarySchema,
    "member care request"
  );
}

function audits(
  { app, adminToken }: CareFixture,
  action: string,
  resourceType = "care_follow_up"
) {
  return auditRowsFor(app, adminToken, action, resourceType);
}
