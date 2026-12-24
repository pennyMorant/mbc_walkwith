import {
  memberListResponseSchema,
  memberProfileSchema
} from "@mbc/api-contracts";
import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";

import {
  auditRowsFor,
  idempotencyConflict
} from "./client_request_test_helpers.js";
import { expectResponseData } from "./contract_assertions.js";
import { buildTestApp, login } from "./route_test_harness.js";

type TestApp = Awaited<ReturnType<typeof buildTestApp>>["app"];

/**
 * A member an admin adds carries the form submission's clientRequestId:
 * sending it again after a lost answer returns the member it created
 * instead of refusing the email that member now has.
 */
describe("admin member create", () => {
  it("answers a retried submission with the member it created, once and audited once", async () => {
    const { app, close, accessToken } = await adminFixture();
    const submission = {
      clientRequestId: randomUUID(),
      email: "Retry.Member@example.com",
      displayName: "Retry Member",
      phone: "+1 555 0150",
      roles: ["member"]
    };

    const first = await create(app, accessToken, submission);
    expect(first.statusCode).toBe(200);
    const created = expectResponseData(
      first,
      memberProfileSchema,
      "admin member create"
    );
    // The member now has the email; the retry is not checked against it.
    const retried = await create(app, accessToken, {
      ...submission,
      email: "retry.member@example.com",
      displayName: "  Retry Member  "
    });
    expect(retried.statusCode).toBe(200);
    expect(
      expectResponseData(retried, memberProfileSchema, "admin member retry")
    ).toEqual(created);

    expect(await membersWithEmail(app, accessToken, created.email)).toHaveLength(
      1
    );
    expect(await createAudits(app, accessToken)).toHaveLength(1);
    await close();
  });

  it("refuses the same submission id with another member and changes nothing", async () => {
    const { app, close, accessToken } = await adminFixture();
    const clientRequestId = randomUUID();
    const created = expectResponseData(
      await create(app, accessToken, {
        clientRequestId,
        email: "first.submission@example.com",
        displayName: "First Submission"
      }),
      memberProfileSchema,
      "admin member create"
    );

    for (const changed of [
      { email: "other.submission@example.com", displayName: "First Submission" },
      { email: "first.submission@example.com", displayName: "Renamed" },
      {
        email: "first.submission@example.com",
        displayName: "First Submission",
        roles: ["leader"]
      },
      {
        email: "first.submission@example.com",
        displayName: "First Submission",
        address: "1 Synthetic Lane"
      }
    ]) {
      const refused = await create(app, accessToken, {
        clientRequestId,
        ...changed
      });
      expect(refused.statusCode, JSON.stringify(changed)).toBe(409);
      expect(refused.json().error).toMatchObject(
        idempotencyConflict({ memberId: created.id })
      );
    }

    expect(
      await membersWithEmail(app, accessToken, "other.submission@example.com")
    ).toEqual([]);
    expect(
      await membersWithEmail(app, accessToken, created.email)
    ).toEqual([
      expect.objectContaining({ id: created.id, displayName: "First Submission" })
    ]);
    expect(await createAudits(app, accessToken)).toHaveLength(1);
    await close();
  });

  it("answers a retry with the member as an admin changed it since", async () => {
    const { app, close, accessToken } = await adminFixture();
    const submission = {
      clientRequestId: randomUUID(),
      email: "changed.since@example.com",
      displayName: "Changed Since"
    };
    const created = expectResponseData(
      await create(app, accessToken, submission),
      memberProfileSchema,
      "admin member create"
    );
    const update = await app.inject({
      method: "PATCH",
      url: `/v1/admin/members/${created.id}`,
      headers: { authorization: `Bearer ${accessToken}` },
      payload: { status: "inactive" }
    });
    expect(update.statusCode).toBe(200);

    const retried = await create(app, accessToken, submission);
    expect(retried.statusCode).toBe(200);
    expect(
      expectResponseData(retried, memberProfileSchema, "admin member retry")
    ).toMatchObject({ id: created.id, status: "inactive" });
    await close();
  });

  it("treats each new submission as a new member and requires the submission id", async () => {
    const { app, close, accessToken } = await adminFixture();
    const member = {
      email: "two.submissions@example.com",
      displayName: "Two Submissions"
    };

    const first = await create(app, accessToken, {
      clientRequestId: randomUUID(),
      ...member
    });
    expect(first.statusCode).toBe(200);
    // Another submission for the same email is a second member, refused
    // for its email.
    const second = await create(app, accessToken, {
      clientRequestId: randomUUID(),
      ...member
    });
    expect(second.statusCode).toBe(409);
    expect(second.json().error).toMatchObject({ code: "member_email_conflict" });
    for (const clientRequestId of [undefined, "not-a-uuid"]) {
      const response = await create(app, accessToken, {
        clientRequestId,
        ...member,
        email: "no.submission.id@example.com"
      });
      expect(response.statusCode).toBe(400);
      expect(response.json().error).toMatchObject({ code: "validation_failed" });
    }

    expect(
      await membersWithEmail(app, accessToken, "no.submission.id@example.com")
    ).toEqual([]);
    expect(await createAudits(app, accessToken)).toHaveLength(1);
    await close();
  });
});

async function adminFixture() {
  const harness = await buildTestApp();
  const { accessToken } = await login(harness.app);
  return { app: harness.app, close: harness.close, accessToken };
}

function create(
  app: TestApp,
  accessToken: string,
  payload: Record<string, unknown>
) {
  return app.inject({
    method: "POST",
    url: "/v1/admin/members",
    headers: { authorization: `Bearer ${accessToken}` },
    payload
  });
}

async function membersWithEmail(
  app: TestApp,
  accessToken: string,
  email: string
) {
  return expectResponseData(
    await app.inject({
      method: "GET",
      url: `/v1/admin/members?query=${encodeURIComponent(email)}`,
      headers: { authorization: `Bearer ${accessToken}` }
    }),
    memberListResponseSchema,
    "admin members"
  ).items.filter((member) => member.email === email);
}

function createAudits(app: TestApp, accessToken: string) {
  return auditRowsFor(app, accessToken, "member.create", "member");
}
