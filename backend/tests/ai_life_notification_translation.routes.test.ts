import { randomUUID } from "node:crypto";
import {
  aiManagementOverviewSchema,
  auditLogListResponseSchema
} from "@mbc/api-contracts";
import { afterEach, describe, expect, it, vi } from "vitest";

import { expectResponseData } from "./contract_assertions.js";
import { buildTestApp, login } from "./route_test_harness.js";

describe("AI Life notification translation routes", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("audits failed Life notification translation requests", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken } = await login(app);
    const postResponse = await app.inject({
      method: "POST",
      url: "/v1/admin/life-posts",
      headers: { authorization: `Bearer ${accessToken}` },
      payload: {
        clientRequestId: randomUUID(),
        type: "announcement",
        title: "Translation audit post",
        body: "",
        visibility: "private"
      }
    });
    expect(postResponse.statusCode).toBe(200);
    const postId = postResponse.json().data.id as string;

    const response = await app.inject({
      method: "POST",
      url: `/v1/admin/life-posts/${postId}/notification-translation`,
      headers: { authorization: `Bearer ${accessToken}` },
      payload: {
        targetLocale: "es",
        title: "Sunday gathering",
        body: "Join us this week."
      }
    });
    expect(response.statusCode).toBe(503);

    const auditResponse = await app.inject({
      method: "GET",
      url: `/v1/admin/audit-logs?action=ai.content_translation.failed&resourceType=life_post_notification&resourceId=${postId}&limit=20`,
      headers: { authorization: `Bearer ${accessToken}` }
    });
    expect(auditResponse.statusCode).toBe(200);
    const audit = expectResponseData(
      auditResponse,
      auditLogListResponseSchema,
      "failed Life notification translation audit"
    );
    expect(audit.items[0]?.afterJson).toMatchObject({
      outcome: "failed",
      task: "content_translation",
      locale: "es",
      error: { code: "ai_provider_disabled" }
    });
    await harness.close();
  });

  it("records successful and rate-limited notification translations against the Life post", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          choices: [{ message: { content: JSON.stringify({ title: "Reunión dominical", body: "Acompáñenos esta semana." }) } }],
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
    const postResponse = await app.inject({
      method: "POST",
      url: "/v1/admin/life-posts",
      headers: { authorization: `Bearer ${accessToken}` },
      payload: { clientRequestId: randomUUID(), type: "announcement", title: "Sunday", body: "Join us this week.", visibility: "private" }
    });
    const postId = postResponse.json().data.id as string;
    const payload = {
      targetLocale: "es",
      title: "Sunday gathering",
      body: "Join us this week."
    };

    const firstResponse = await app.inject({
      method: "POST",
      url: `/v1/admin/life-posts/${postId}/notification-translation`,
      headers: { authorization: `Bearer ${accessToken}` },
      payload
    });
    expect(firstResponse.statusCode).toBe(200);
    expect(firstResponse.json().data).toEqual({
      title: "Reunión dominical",
      body: "Acompáñenos esta semana."
    });

    const secondResponse = await app.inject({
      method: "POST",
      url: `/v1/admin/life-posts/${postId}/notification-translation`,
      headers: { authorization: `Bearer ${accessToken}` },
      payload
    });
    expect(secondResponse.statusCode).toBe(429);

    const auditsResponse = await app.inject({
      method: "GET",
      url: `/v1/admin/audit-logs?resourceType=life_post_notification&resourceId=${postId}&limit=20`,
      headers: { authorization: `Bearer ${accessToken}` }
    });
    const audits = expectResponseData(
      auditsResponse,
      auditLogListResponseSchema,
      "Life notification translation audits"
    );
    expect(audits.items.map((item) => item.action)).toEqual(
      expect.arrayContaining([
        "ai.content_translation.generate"
      ])
    );
    expect(audits.items.map((item) => item.action)).not.toContain(
      "ai.content_translation.failed"
    );
    expect(JSON.stringify(audits.items)).not.toContain("Join us this week.");

    const managementResponse = await app.inject({
      method: "GET",
      url: "/v1/admin/ai/management",
      headers: { authorization: `Bearer ${accessToken}` }
    });
    expect(managementResponse.statusCode).toBe(200);
    const management = expectResponseData(
      managementResponse,
      aiManagementOverviewSchema,
      "AI management usage"
    );
    expect(management.usage).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          task: "content_translation",
          resourceType: "life_post_notification",
          resourceId: postId,
          status: "succeeded",
          inputTokens: 4,
          outputTokens: 5,
          totalTokens: 9,
          latencyMs: expect.any(Number)
        })
      ])
    );
    expect(management.monthTokens).toBe(9);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await harness.close();
  });

  it("uses the content translation policy for a shared provider", async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      new Response(
        JSON.stringify({
          choices: [{ message: { content: JSON.stringify({ title: "Reunión dominical" }) } }],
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
      aiModel: "default-model"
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
      "AI management policy"
    );
    const translationPolicy = management.policies.find(
      (policy) => policy.capability === "content_translation"
    );
    expect(translationPolicy).toBeDefined();

    const updatedPolicy = await app.inject({
      method: "PUT",
      url: "/v1/admin/ai/policies/content_translation",
      headers: { authorization: `Bearer ${accessToken}` },
      payload: {
        ...translationPolicy,
        model: "translation-model",
        maxOutputTokens: 77,
        timeoutMs: 30_000
      }
    });
    expect(updatedPolicy.statusCode).toBe(200);

    const created = await app.inject({
      method: "POST",
      url: "/v1/admin/life-posts",
      headers: { authorization: `Bearer ${accessToken}` },
      payload: { clientRequestId: randomUUID(), type: "announcement", title: "Sunday", body: "", visibility: "private" }
    });
    const postId = created.json().data.id as string;
    const response = await app.inject({
      method: "POST",
      url: `/v1/admin/life-posts/${postId}/notification-translation`,
      headers: { authorization: `Bearer ${accessToken}` },
      payload: { targetLocale: "es", title: "Sunday gathering" }
    });
    expect(response.statusCode).toBe(200);
    const requestBody = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(requestBody).toMatchObject({
      model: "translation-model",
      max_tokens: 77
    });
    await harness.close();
  });

  it("does not generate notification translations after a Life post is published", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const harness = await buildTestApp({
      aiProvider: "openai_compatible",
      aiApiKey: "test-key",
      aiBaseUrl: "https://relay.example.com/v1",
      aiModel: "test-model"
    });
    const { app } = harness;
    const { accessToken } = await login(app);
    const created = await app.inject({
      method: "POST",
      url: "/v1/admin/life-posts",
      headers: { authorization: `Bearer ${accessToken}` },
      payload: { clientRequestId: randomUUID(), type: "announcement", title: "Sunday", body: "Join us this week.", visibility: "private" }
    });
    const post = created.json().data as { id: string; revision: number };
    const published = await app.inject({
      method: "POST",
      url: `/v1/admin/life-posts/${post.id}/publish`,
      headers: {
        authorization: `Bearer ${accessToken}`,
        "x-life-post-revision": String(post.revision)
      },
      payload: { visibility: "public" }
    });
    expect(published.statusCode).toBe(200);

    const response = await app.inject({
      method: "POST",
      url: `/v1/admin/life-posts/${post.id}/notification-translation`,
      headers: { authorization: `Bearer ${accessToken}` },
      payload: { targetLocale: "es", title: "Sunday gathering" }
    });
    expect(response.statusCode).toBe(409);
    expect(response.json().error.code).toBe(
      "life_post_notification_translation_not_allowed"
    );
    expect(fetchMock).not.toHaveBeenCalled();
    await harness.close();
  });
});
