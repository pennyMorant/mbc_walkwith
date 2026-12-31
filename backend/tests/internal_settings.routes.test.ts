import { describe, expect, it } from "vitest";

import { buildTestApp, login } from "./route_test_harness.js";

describe("settings a module keeps for itself", () => {
  it("does not list or change the AI configuration through the settings API", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken } = await login(app);
    const headers = { authorization: `Bearer ${accessToken}` };
    const saved = await app.inject({
      method: "PUT",
      url: "/v1/admin/ai/providers/synthetic",
      headers,
      payload: {
        label: "Synthetic",
        type: "openai_compatible",
        enabled: true,
        baseUrl: "https://relay.example.com/v1",
        apiKey: "synthetic-key-1234",
        defaultModel: "synthetic-model"
      }
    });
    expect(saved.statusCode).toBe(200);

    for (const query of ["", "?category=ai", "?query=runtime"]) {
      const listed = await app.inject({
        method: "GET",
        url: `/v1/admin/settings${query}`,
        headers
      });
      expect(listed.statusCode).toBe(200);
      expect(listed.body).not.toContain("ai.runtime");
      expect(listed.body).not.toContain("encryptedApiKey");
    }

    const changed = await app.inject({
      method: "PATCH",
      url: "/v1/admin/settings/ai.runtime",
      headers,
      payload: { value: { providers: [], policies: [] } }
    });
    expect(changed.statusCode).toBe(404);
    const overview = await app.inject({
      method: "GET",
      url: "/v1/admin/ai/management",
      headers
    });
    expect(overview.json().data.providers).toMatchObject([
      { id: "synthetic", apiKeyConfigured: true, apiKeySuffix: "1234" }
    ]);
    const audits = await app.inject({
      method: "GET",
      url: "/v1/admin/audit-logs?action=setting.update",
      headers
    });
    expect(audits.json().data.items).toEqual([]);
    await harness.close();
  });
});
