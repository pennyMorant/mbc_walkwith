import {
  aiDraftResponseSchema,
  aiManagementOverviewSchema,
  aiStatusResponseSchema,
  auditLogListResponseSchema
} from "@mbc/api-contracts";
import { afterEach, describe, expect, it, vi } from "vitest";

import { mockSuccessfulAiFetch } from "./ai_route_helpers.js";
import { expectResponseData } from "./contract_assertions.js";
import { buildTestApp, login } from "./route_test_harness.js";

describe("AI routes", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns admin AI provider status", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken } = await login(app);

    const response = await app.inject({
      method: "GET",
      url: "/v1/admin/ai/status",
      headers: {
        authorization: `Bearer ${accessToken}`
      }
    });

    expect(response.statusCode).toBe(200);
    const status = expectResponseData(
      response,
      aiStatusResponseSchema,
      "admin AI status"
    );
    expect(status).toMatchObject({
      enabled: false,
      provider: "disabled",
      model: null,
      auditEnabled: true
    });
    expect(status.supportedAdminTasks).toContain("sermon_summary");
    await harness.close();
  });

  it("returns only the provider key suffix and preserves it when omitted", async () => {
    const harness = await buildTestApp({
      aiProvider: "openai_compatible",
      aiApiKey: "test-secret-7890",
      aiBaseUrl: "https://relay.example.com/v1",
      aiModel: "test-model"
    });
    const { app } = harness;
    const { accessToken } = await login(app);
    const headers = { authorization: `Bearer ${accessToken}` };

    const managementResponse = await app.inject({
      method: "GET",
      url: "/v1/admin/ai/management",
      headers
    });
    const management = expectResponseData(
      managementResponse,
      aiManagementOverviewSchema,
      "AI provider key suffix"
    );
    const provider = management.providers[0];
    expect(provider).toMatchObject({
      id: "environment",
      apiKeyConfigured: true,
      apiKeySuffix: "7890"
    });
    expect(JSON.stringify(management)).not.toContain("test-secret-7890");

    const saveResponse = await app.inject({
      method: "PUT",
      url: "/v1/admin/ai/providers/environment",
      headers,
      payload: {
        label: "Environment updated",
        type: "openai_compatible",
        enabled: true,
        baseUrl: "https://relay.example.com/v1",
        defaultModel: "test-model"
      }
    });
    expect(saveResponse.statusCode).toBe(200);
    expect(saveResponse.json().data).toMatchObject({
      apiKeyConfigured: true,
      apiKeySuffix: "7890"
    });
    await harness.close();
  });

  it("returns a structured provider-disabled error for admin drafts", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken } = await login(app);

    const response = await app.inject({
      method: "POST",
      url: "/v1/admin/ai/drafts",
      headers: {
        authorization: `Bearer ${accessToken}`
      },
      payload: {
        task: "life_post_draft",
        locale: "zh-Hans",
        input: {
          title: "主日聚餐",
          body: "请帮我写一段活动公告。"
        },
        resource: {
          resourceType: "life_post",
          resourceId: "life-1"
        }
      }
    });

    expect(response.statusCode).toBe(503);
    expect(response.json().error).toMatchObject({
      code: "ai_provider_disabled",
      category: "provider_disabled",
      sourceLayer: "capability",
      nextAction: "configure_provider"
    });

    const auditResponse = await app.inject({
      method: "GET",
      url: "/v1/admin/audit-logs?action=ai.admin_draft.failed&resourceType=life_post&resourceId=life-1&limit=20",
      headers: {
        authorization: `Bearer ${accessToken}`
      }
    });
    expect(auditResponse.statusCode).toBe(200);
    const audit = expectResponseData(
      auditResponse,
      auditLogListResponseSchema,
      "failed admin AI draft audit"
    );
    expect(audit.items[0]).toMatchObject({
      action: "ai.admin_draft.failed",
      resourceType: "life_post",
      resourceId: "life-1",
      afterJson: {
        outcome: "failed",
        task: "life_post_draft",
        provider: "disabled",
        error: {
          code: "ai_provider_disabled",
          sourceLayer: "capability",
          retryable: false
        },
        input: {
          hasTitle: true,
          bodyLength: 11
        }
      }
    });
    expect(JSON.stringify(audit.items[0]?.afterJson)).not.toContain(
      "请帮我写一段活动公告。"
    );
    await harness.close();
  });

  it("reserves token quota for the actual admin draft input length", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          choices: [{ message: { content: "Generated draft." } }],
          usage: { prompt_tokens: 4, completion_tokens: 5, total_tokens: 9 }
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      )
    );
    vi.stubGlobal("fetch", fetchMock);
    const harness = await buildTestApp({
      aiProvider: "openai_compatible",
      aiApiKey: "test-key",
      aiBaseUrl: "https://relay.example.com/v1",
      aiModel: "test-model",
      aiAdminRateLimitPerWindow: 1
    });
    const { app } = harness;
    const { accessToken } = await login(app);
    const managementResponse = await app.inject({
      method: "GET",
      url: "/v1/admin/ai/management",
      headers: { authorization: `Bearer ${accessToken}` }
    });
    const management = expectResponseData(
      managementResponse,
      aiManagementOverviewSchema,
      "AI management token quota"
    );
    const draftPolicy = management.policies.find(
      (policy) => policy.capability === "admin_drafts"
    );
    expect(draftPolicy).toBeDefined();
    const policyResponse = await app.inject({
      method: "PUT",
      url: "/v1/admin/ai/policies/admin_drafts",
      headers: { authorization: `Bearer ${accessToken}` },
      payload: { ...draftPolicy, maxOutputTokens: 100 }
    });
    expect(policyResponse.statusCode).toBe(200);
    const budgetResponse = await app.inject({
      method: "PUT",
      url: "/v1/admin/ai/budget",
      headers: { authorization: `Bearer ${accessToken}` },
      payload: { dailyTokenLimit: 2_000, monthlyTokenLimit: null }
    });
    expect(budgetResponse.statusCode).toBe(200);

    const response = await app.inject({
      method: "POST",
      url: "/v1/admin/ai/drafts",
      headers: { authorization: `Bearer ${accessToken}` },
      payload: {
        task: "life_post_draft",
        locale: "en",
        input: { body: "a".repeat(12_000), context: [] }
      }
    });
    expect(response.statusCode).toBe(429);
    expect(response.json().error.code).toBe("ai_token_quota_exceeded");
    expect(fetchMock).not.toHaveBeenCalled();

    const disabledQuota = await app.inject({
      method: "PUT",
      url: "/v1/admin/ai/budget",
      headers: { authorization: `Bearer ${accessToken}` },
      payload: { dailyTokenLimit: null, monthlyTokenLimit: null }
    });
    expect(disabledQuota.statusCode).toBe(200);
    const retry = await app.inject({
      method: "POST",
      url: "/v1/admin/ai/drafts",
      headers: { authorization: `Bearer ${accessToken}` },
      payload: {
        task: "life_post_draft",
        locale: "en",
        input: { body: "Short draft.", context: [] }
      }
    });
    expect(retry.statusCode).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await harness.close();
  });

  it("rejects admin AI tasks attributed to unrelated resources", async () => {
    const fetchMock = mockSuccessfulAiFetch();
    const harness = await buildTestApp({
      aiProvider: "openai_compatible",
      aiApiKey: "test-key",
      aiBaseUrl: "https://relay.example.com/v1",
      aiModel: "test-model"
    });
    const { app } = harness;
    const { accessToken } = await login(app);

    const response = await app.inject({
      method: "POST",
      url: "/v1/admin/ai/drafts",
      headers: {
        authorization: `Bearer ${accessToken}`
      },
      payload: {
        task: "sermon_summary",
        locale: "en",
        input: {
          title: "Sunday sermon",
          body: "Reviewed sermon manuscript."
        },
        resource: {
          resourceType: "life_post",
          resourceId: "life-1"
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

  it("reports invalid provider generation limits as misconfigured", async () => {
    const harness = await buildTestApp({
      aiProvider: "openai",
      aiApiKey: "test-key",
      aiModel: "test-model",
      aiMaxOutputTokens: 0
    });
    const { app } = harness;
    const { accessToken } = await login(app);

    const response = await app.inject({
      method: "GET",
      url: "/v1/admin/ai/status",
      headers: {
        authorization: `Bearer ${accessToken}`
      }
    });

    expect(response.statusCode).toBe(200);
    const status = expectResponseData(
      response,
      aiStatusResponseSchema,
      "misconfigured admin AI status"
    );
    expect(status).toMatchObject({
      enabled: false,
      provider: "openai",
      model: "test-model"
    });
    await harness.close();
  });

  it("rate limits admin AI draft generation before repeated provider calls", async () => {
    const fetchMock = mockSuccessfulAiFetch();
    const harness = await buildTestApp({
      aiProvider: "openai_compatible",
      aiApiKey: "test-key",
      aiBaseUrl: "https://relay.example.com/v1",
      aiModel: "test-model",
      aiAdminRateLimitPerWindow: 1
    });
    const { app } = harness;
    const { accessToken } = await login(app);

    const firstResponse = await app.inject({
      method: "POST",
      url: "/v1/admin/ai/drafts",
      headers: {
        authorization: `Bearer ${accessToken}`
      },
      payload: {
        task: "notification_draft",
        locale: "en",
        input: {
          title: "Sunday service",
          body: "Service starts at 10 AM."
        },
        resource: {
          resourceType: "life_post",
          resourceId: "life-1"
        }
      }
    });
    expect(firstResponse.statusCode).toBe(200);
    expectResponseData(
      firstResponse,
      aiDraftResponseSchema,
      "admin AI draft"
    );
    expect(firstResponse.headers["x-ratelimit-limit"]).toBe("1");
    expect(firstResponse.headers["x-ratelimit-remaining"]).toBe("0");

    const auditResponse = await app.inject({
      method: "GET",
      url: "/v1/admin/audit-logs?action=ai.admin_draft.generate&resourceType=life_post&resourceId=life-1&limit=20",
      headers: {
        authorization: `Bearer ${accessToken}`
      }
    });
    expect(auditResponse.statusCode).toBe(200);
    const audit = expectResponseData(
      auditResponse,
      auditLogListResponseSchema,
      "successful admin AI draft audit"
    );
    expect(audit.items[0]?.afterJson).toMatchObject({
      outcome: "generated",
      task: "notification_draft",
      input: {
        hasTitle: true,
        bodyLength: 24
      },
      outputLength: 28
    });
    expect(JSON.stringify(audit.items[0]?.afterJson)).not.toContain(
      "Service starts at 10 AM."
    );

    const secondResponse = await app.inject({
      method: "POST",
      url: "/v1/admin/ai/drafts",
      headers: {
        authorization: `Bearer ${accessToken}`
      },
      payload: {
        task: "notification_draft",
        locale: "en",
        input: {
          title: "Sunday service",
          body: "Service starts at 10 AM."
        },
        resource: {
          resourceType: "life_post",
          resourceId: "life-1"
        }
      }
    });

    expect(secondResponse.statusCode).toBe(429);
    expect(secondResponse.json().error).toMatchObject({
      code: "ai_rate_limited",
      category: "rate_limited",
      sourceLayer: "surface",
      nextAction: "wait_and_retry",
      evidence: {
        scope: "admin",
        limit: 1
      }
    });
    expect(secondResponse.headers["retry-after"]).toEqual(expect.any(String));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await harness.close();
  });
});
