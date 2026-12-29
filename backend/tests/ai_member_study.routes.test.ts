import {
  aiDraftResponseSchema,
  auditLogListResponseSchema
} from "@mbc/api-contracts";
import { afterEach, describe, expect, it, vi } from "vitest";

import { mockSuccessfulAiFetch } from "./ai_route_helpers.js";
import { expectResponseData } from "./contract_assertions.js";
import { buildTestApp, login, loginMember } from "./route_test_harness.js";

describe("AI member study routes", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("requires member auth for study assistance", async () => {
    const harness = await buildTestApp();
    const { app } = harness;

    const response = await app.inject({
      method: "POST",
      url: "/v1/member/ai/study",
      payload: {
        task: "bible_study_help",
        locale: "en",
        input: {
          reference: "Romans 8:28",
          question: "What does this mean?"
        },
        resource: {
          resourceType: "bible_passage",
          resourceId: "rom.8.28"
        }
      }
    });

    expect(response.statusCode).toBe(401);
    expect(response.json().error).toMatchObject({
      code: "member_auth_required",
      sourceLayer: "surface",
      nextAction: "sign_in"
    });
    await harness.close();
  });

  it("uses the same provider-disabled contract for authenticated members", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken: adminAccessToken } = await login(app);
    const member = await loginMember(app, {
      email: "ai-member@example.com",
      displayName: "AI Member"
    });

    const response = await app.inject({
      method: "POST",
      url: "/v1/member/ai/study",
      headers: {
        authorization: `Bearer ${member.accessToken}`
      },
      payload: {
        task: "bible_study_help",
        locale: "en",
        input: {
          reference: "Romans 8:28",
          question: "What does this mean?"
        },
        resource: {
          resourceType: "bible_passage",
          resourceId: "rom.8.28"
        }
      }
    });

    expect(response.statusCode).toBe(503);
    expect(response.json().error.code).toBe("ai_provider_disabled");

    const auditResponse = await app.inject({
      method: "GET",
      url: "/v1/admin/audit-logs?action=ai.member_study.failed&resourceType=bible_passage&resourceId=rom.8.28&limit=20",
      headers: {
        authorization: `Bearer ${adminAccessToken}`
      }
    });
    expect(auditResponse.statusCode).toBe(200);
    const audit = expectResponseData(
      auditResponse,
      auditLogListResponseSchema,
      "failed member AI study audit"
    );
    expect(audit.items[0]).toMatchObject({
      actorUserId: member.memberId,
      action: "ai.member_study.failed",
      resourceType: "bible_passage",
      resourceId: "rom.8.28",
      afterJson: {
        outcome: "failed",
        task: "bible_study_help",
        error: {
          code: "ai_provider_disabled"
        },
        input: {
          hasReference: true,
          hasQuestion: true,
          questionLength: 20
        }
      }
    });
    expect(JSON.stringify(audit.items[0]?.afterJson)).not.toContain(
      "What does this mean?"
    );
    await harness.close();
  });

  it("rejects member AI tasks attributed to the wrong resource type", async () => {
    const fetchMock = mockSuccessfulAiFetch();
    const harness = await buildTestApp({
      aiProvider: "openai_compatible",
      aiApiKey: "test-key",
      aiBaseUrl: "https://relay.example.com/v1",
      aiModel: "test-model"
    });
    const { app } = harness;
    const member = await loginMember(app, {
      email: "invalid-ai-resource@example.com",
      displayName: "Invalid AI Resource"
    });

    const response = await app.inject({
      method: "POST",
      url: "/v1/member/ai/study",
      headers: {
        authorization: `Bearer ${member.accessToken}`
      },
      payload: {
        task: "bible_study_help",
        locale: "en",
        input: {
          reference: "Romans 8:28",
          question: "What does this mean?"
        },
        resource: {
          resourceType: "sermon",
          resourceId: "sermon-1"
        }
      }
    });

    expect(response.statusCode).toBe(400);
    expect(response.json().error).toMatchObject({
      code: "validation_failed",
      category: "validation_error",
      sourceLayer: "surface"
    });
    expect(fetchMock).not.toHaveBeenCalled();
    await harness.close();
  });

  it("requires task-specific member questions and Bible references", async () => {
    const fetchMock = mockSuccessfulAiFetch();
    const harness = await buildTestApp({
      aiProvider: "openai_compatible",
      aiApiKey: "test-key",
      aiBaseUrl: "https://relay.example.com/v1",
      aiModel: "test-model"
    });
    const { app } = harness;
    const member = await loginMember(app, {
      email: "invalid-ai-input@example.com",
      displayName: "Invalid AI Input"
    });

    const invalidPayloads = [
      {
        task: "bible_study_help",
        locale: "en",
        input: {
          reference: "Romans 8:28",
          question: " "
        },
        resource: {
          resourceType: "bible_passage",
          resourceId: "rom.8.28"
        }
      },
      {
        task: "bible_study_help",
        locale: "en",
        input: {
          question: "What does this mean?"
        },
        resource: {
          resourceType: "bible_passage",
          resourceId: "rom.8.28"
        }
      },
      {
        task: "sermon_qa",
        locale: "en",
        input: {
          title: "Sunday sermon",
          question: " "
        },
        resource: {
          resourceType: "sermon",
          resourceId: "sermon-1"
        }
      }
    ];

    for (const payload of invalidPayloads) {
      const response = await app.inject({
        method: "POST",
        url: "/v1/member/ai/study",
        headers: {
          authorization: `Bearer ${member.accessToken}`
        },
        payload
      });
      expect(response.statusCode).toBe(400);
      expect(response.json().error).toMatchObject({
        code: "validation_failed",
        category: "validation_error",
        sourceLayer: "surface"
      });
    }

    expect(fetchMock).not.toHaveBeenCalled();
    await harness.close();
  });

  it("rate limits member AI study generation", async () => {
    const fetchMock = mockSuccessfulAiFetch();
    const harness = await buildTestApp({
      aiProvider: "openai_compatible",
      aiApiKey: "test-key",
      aiBaseUrl: "https://relay.example.com/v1",
      aiModel: "test-model",
      aiMemberRateLimitPerWindow: 1
    });
    const { app } = harness;
    const member = await loginMember(app, {
      email: "rate-limited-ai-member@example.com",
      displayName: "Rate Limited AI Member"
    });

    const payload = {
      task: "bible_study_help",
      locale: "en",
      input: {
        reference: "Romans 8:28",
        question: "What does this mean?"
      },
      resource: {
        resourceType: "bible_passage",
        resourceId: "rom.8.28"
      }
    };
    const firstResponse = await app.inject({
      method: "POST",
      url: "/v1/member/ai/study",
      headers: {
        authorization: `Bearer ${member.accessToken}`
      },
      payload
    });
    expect(firstResponse.statusCode).toBe(200);
    expectResponseData(
      firstResponse,
      aiDraftResponseSchema,
      "member AI study"
    );

    const secondResponse = await app.inject({
      method: "POST",
      url: "/v1/member/ai/study",
      headers: {
        authorization: `Bearer ${member.accessToken}`
      },
      payload
    });

    expect(secondResponse.statusCode).toBe(429);
    expect(secondResponse.json().error).toMatchObject({
      code: "ai_rate_limited",
      evidence: {
        scope: "member",
        limit: 1
      }
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await harness.close();
  });
});
