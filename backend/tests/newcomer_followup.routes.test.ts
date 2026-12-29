import { randomUUID } from "node:crypto";
import {
  auditLogListResponseSchema,
  newcomerFollowUpListResponseSchema,
  newcomerFollowUpSchema,
  newcomerProfileListResponseSchema,
  newcomerProfileSchema,
  newcomerSubmissionSchema
} from "@mbc/api-contracts";
import { describe, expect, it } from "vitest";

import { expectResponseData } from "./contract_assertions.js";
import { buildTestApp, login } from "./route_test_harness.js";

describe("newcomer follow-up routes", () => {
  it("accepts public newcomer submissions and keeps follow-up notes admin-only", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken: adminToken } = await login(app);

    const createResponse = await app.inject({
      method: "POST",
      url: "/v1/newcomers",
      headers: {
        "x-external-user-id": "ext_installation_1"
      },
      payload: {
        clientRequestId: randomUUID(),
        externalUserId: "ext_installation_1",
        displayName: "New Friend",
        email: "new.friend@example.com",
        phone: "626-555-0100",
        preferredLanguage: "zh-Hans",
        source: "app",
        interest: "Please contact me about Sunday worship."
      }
    });
    expect(createResponse.statusCode).toBe(200);
    const newcomer = expectResponseData(
      createResponse,
      newcomerSubmissionSchema,
      "newcomer create"
    );
    expect(newcomer).toMatchObject({
      displayName: "New Friend",
      status: "new"
    });
    expect(createResponse.json().data).not.toHaveProperty("email");
    expect(createResponse.json().data).not.toHaveProperty("phone");
    expect(createResponse.json().data).not.toHaveProperty("interest");
    expect(createResponse.json().data).not.toHaveProperty("externalUserId");

    const listResponse = await app.inject({
      method: "GET",
      url: "/v1/admin/newcomers?limit=20",
      headers: {
        authorization: `Bearer ${adminToken}`
      }
    });
    expect(listResponse.statusCode).toBe(200);
    const list = expectResponseData(
      listResponse,
      newcomerProfileListResponseSchema,
      "admin newcomer list"
    );
    expect(list.items.map((item) => item.id)).toContain(newcomer.id);

    const updateResponse = await app.inject({
      method: "PATCH",
      url: `/v1/admin/newcomers/${newcomer.id}`,
      headers: {
        authorization: `Bearer ${adminToken}`
      },
      payload: {
        status: "contacted",
        assigneeName: "Pastor Lee",
        nextFollowUpAt: "2026-07-12T18:00:00.000Z"
      }
    });
    expect(updateResponse.statusCode).toBe(200);
    const updated = expectResponseData(
      updateResponse,
      newcomerProfileSchema,
      "admin newcomer update"
    );
    expect(updated).toMatchObject({
      id: newcomer.id,
      status: "contacted",
      assigneeName: "Pastor Lee",
      nextFollowUpAt: "2026-07-12T18:00:00.000Z"
    });

    const followUpResponse = await app.inject({
      method: "POST",
      url: `/v1/admin/newcomers/${newcomer.id}/follow-ups`,
      headers: {
        authorization: `Bearer ${adminToken}`
      },
      payload: {
        clientRequestId: randomUUID(),
        note: "Called and invited them to lunch after service."
      }
    });
    expect(followUpResponse.statusCode).toBe(200);
    const followUp = expectResponseData(
      followUpResponse,
      newcomerFollowUpSchema,
      "admin newcomer follow-up create"
    );
    expect(followUp).toMatchObject({
      newcomerId: newcomer.id,
      note: "Called and invited them to lunch after service."
    });

    const followUpsResponse = await app.inject({
      method: "GET",
      url: `/v1/admin/newcomers/${newcomer.id}/follow-ups`,
      headers: {
        authorization: `Bearer ${adminToken}`
      }
    });
    expect(followUpsResponse.statusCode).toBe(200);
    const followUps = expectResponseData(
      followUpsResponse,
      newcomerFollowUpListResponseSchema,
      "admin newcomer follow-up list"
    );
    expect(followUps.items[0]?.id).toBe(followUp.id);

    const auditResponse = await app.inject({
      method: "GET",
      url: "/v1/admin/audit-logs?resourceType=newcomer_follow_up&limit=20",
      headers: {
        authorization: `Bearer ${adminToken}`
      }
    });
    expect(auditResponse.statusCode).toBe(200);
    const audit = expectResponseData(
      auditResponse,
      auditLogListResponseSchema,
      "newcomer follow-up audit"
    );
    expect(audit.items[0]?.afterJson).toMatchObject({
      newcomerId: newcomer.id,
      hasNote: true
    });
    expect(JSON.stringify(auditResponse.json())).not.toContain(
      "Called and invited"
    );

    const submissionAuditResponse = await app.inject({
      method: "GET",
      url: `/v1/admin/audit-logs?resourceType=newcomer&resourceId=${newcomer.id}&limit=20`,
      headers: {
        authorization: `Bearer ${adminToken}`
      }
    });
    expect(submissionAuditResponse.statusCode).toBe(200);
    expect(JSON.stringify(submissionAuditResponse.json())).not.toContain(
      "Please contact me"
    );

    await harness.close();
  });

  it("requires a usable contact method or installation identity", async () => {
    const harness = await buildTestApp();
    try {
      const { accessToken: adminToken } = await login(harness.app);
      const missingIdentityResponse = await harness.app.inject({
        method: "POST",
        url: "/v1/newcomers",
        payload: {
          clientRequestId: randomUUID(),
          displayName: "Unreachable New Friend"
        }
      });
      expect(missingIdentityResponse.statusCode).toBe(400);

      const conflictingIdentityResponse = await harness.app.inject({
        method: "POST",
        url: "/v1/newcomers",
        headers: {
          "x-external-user-id": "ext_installation_header"
        },
        payload: {
          clientRequestId: randomUUID(),
          externalUserId: "ext_installation_body",
          displayName: "Conflicting Identity",
          email: "conflicting@example.com"
        }
      });
      expect(conflictingIdentityResponse.statusCode).toBe(400);
      expect(conflictingIdentityResponse.json().error).toMatchObject({
        code: "newcomer_external_identity_conflict"
      });

      const headerIdentityResponse = await harness.app.inject({
        method: "POST",
        url: "/v1/newcomers",
        headers: {
          "x-external-user-id": "ext_installation_header"
        },
        payload: {
          clientRequestId: randomUUID(),
          displayName: "Header Identity",
          interest: "Please contact me about a Sunday visit."
        }
      });
      expect(headerIdentityResponse.statusCode).toBe(200);
      const newcomer = expectResponseData(
        headerIdentityResponse,
        newcomerSubmissionSchema,
        "header identity newcomer create"
      );
      const adminResponse = await harness.app.inject({
        method: "GET",
        url: `/v1/admin/newcomers/${newcomer.id}`,
        headers: { authorization: `Bearer ${adminToken}` }
      });
      const adminNewcomer = expectResponseData(
        adminResponse,
        newcomerProfileSchema,
        "header identity admin newcomer"
      );
      expect(adminNewcomer.externalUserId).toBe("ext_installation_header");
    } finally {
      await harness.close();
    }
  });

  it("rejects an empty update", async () => {
    const harness = await buildTestApp();
    try {
      const { accessToken: adminToken } = await login(harness.app);
      const createResponse = await harness.app.inject({
        method: "POST",
        url: "/v1/newcomers",
        headers: { "x-external-user-id": "ext_lifecycle_test" },
        payload: {
          clientRequestId: randomUUID(),
          displayName: "Lifecycle Test"
        }
      });
      const newcomer = expectResponseData(
        createResponse,
        newcomerSubmissionSchema,
        "newcomer lifecycle create"
      );

      const emptyUpdate = await harness.app.inject({
        method: "PATCH",
        url: `/v1/admin/newcomers/${newcomer.id}`,
        headers: { authorization: `Bearer ${adminToken}` },
        payload: {}
      });
      expect(emptyUpdate.statusCode).toBe(400);

    } finally {
      await harness.close();
    }
  });
});
