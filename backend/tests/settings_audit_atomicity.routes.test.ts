import {
  appSettingListResponseSchema,
  auditLogListResponseSchema
} from "@mbc/api-contracts";
import { afterEach, describe, expect, it, vi } from "vitest";

import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import { expectResponseData } from "./contract_assertions.js";
import { buildTestApp, login } from "./route_test_harness.js";

const key = "church.about";

describe("settings audit atomicity", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("rolls a setting back with its failed audit and audits the retry once", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken } = await login(app);
    const headers = { authorization: `Bearer ${accessToken}` };
    const change = (settingKey: string, value: unknown) =>
      app.inject({
        method: "PATCH",
        url: `/v1/admin/settings/${settingKey}`,
        headers,
        payload: { value }
      });
    const storedValue = async () =>
      expectResponseData(
        await app.inject({
          method: "GET",
          url: `/v1/admin/settings?query=${key}`,
          headers
        }),
        appSettingListResponseSchema,
        "settings"
      ).items.find((setting) => setting.key === key)?.value;
    const audits = async () =>
      expectResponseData(
        await app.inject({
          method: "GET",
          url: "/v1/admin/audit-logs?resourceType=setting",
          headers
        }),
        auditLogListResponseSchema,
        "setting audits"
      ).items;

    vi.spyOn(
      InMemoryAuditRepository.prototype,
      "recordAll"
    ).mockRejectedValueOnce(new Error("audit store unavailable"));
    const failed = await change(key, "Synthetic about text.");
    expect(failed.statusCode).toBe(500);
    expect(failed.json().error).toMatchObject({ retryable: true });
    expect(await storedValue()).toBe("");
    expect(await audits()).toEqual([]);

    const retried = await change(key, "Synthetic about text.");
    expect(retried.statusCode).toBe(200);
    expect(await storedValue()).toBe("Synthetic about text.");
    expect(await audits()).toMatchObject([
      {
        action: "setting.update",
        resourceId: key,
        beforeJson: { key, value: "" },
        afterJson: retried.json().data
      }
    ]);

    const missing = await change("synthetic.missing", true);
    expect(missing.statusCode).toBe(404);
    expect(await audits()).toHaveLength(1);
    await harness.close();
  });
});
