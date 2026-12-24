import { settingCompletenessResponseSchema } from "@mbc/api-contracts";
import { describe, expect, it } from "vitest";

import { expectResponseData } from "./contract_assertions.js";
import { buildTestApp, login } from "./route_test_harness.js";

type TestApp = Awaited<ReturnType<typeof buildTestApp>>["app"];

async function completeness(app: TestApp, accessToken: string) {
  return expectResponseData(
    await app.inject({
      method: "GET",
      url: "/v1/admin/settings/completeness",
      headers: { authorization: `Bearer ${accessToken}` }
    }),
    settingCompletenessResponseSchema,
    "settings completeness"
  ).items;
}

async function patch(app: TestApp, accessToken: string, key: string, value: unknown) {
  const response = await app.inject({
    method: "PATCH",
    url: `/v1/admin/settings/${key}`,
    headers: { authorization: `Bearer ${accessToken}` },
    payload: { value }
  });
  expect(response.statusCode).toBe(200);
}

describe("settings completeness", () => {
  it("lists what the public site and the App still lack, each with its setting", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken } = await login(app);

    const fresh = await completeness(app, accessToken);
    expect(
      fresh.map((item) => [item.check, item.locale, item.setting.key])
    ).toEqual([
      ["service_time", "zh-Hans", "publicLanding.service"],
      ["service_time", "en", "publicLanding.en.service"],
      ["service_time", "es", "publicLanding.es.service"],
      ["service_time", "zh-Hant", "publicLanding.zh-Hant.service"],
      ["church_address", null, "church.address"],
      ["church_map_url", null, "church.mapUrl"],
      ["church_contact", null, "church.contactPhone"],
      ["church_about", null, "church.about"],
      ["privacy_policy", null, "legal.privacyPolicyUrl"],
      ["terms_of_use", null, "legal.termsOfUseUrl"]
    ]);
    expect(fresh.every((item) => !item.complete)).toBe(true);
    expect(fresh.find((item) => item.check === "church_address")?.surfaces)
      .toEqual(["public_web", "app"]);
    expect(fresh.find((item) => item.check === "church_about")?.surfaces)
      .toEqual(["app"]);

    await patch(app, accessToken, "church.address", "Example Hall");
    // An email alone is a way to reach the church.
    await patch(app, accessToken, "church.contactEmail", "office@example.org");
    const service = fresh[1]!.setting.value as Record<string, unknown>;
    await patch(app, accessToken, "publicLanding.en.service", {
      ...service,
      facts: [
        {
          id: "sunday",
          label: "Sunday worship 10:00 AM",
          iconName: "mdi-clock-outline",
          sort: 0
        }
      ]
    });

    const after = await completeness(app, accessToken);
    expect(
      after.filter((item) => item.complete).map((item) => [item.check, item.locale])
    ).toEqual([
      ["service_time", "en"],
      ["church_address", null],
      ["church_contact", null]
    ]);
    expect(after.find((item) => item.check === "church_address")?.setting.value)
      .toBe("Example Hall");
    await harness.close();
  });

  it("is an admin read", async () => {
    const harness = await buildTestApp();
    const response = await harness.app.inject({
      method: "GET",
      url: "/v1/admin/settings/completeness"
    });
    expect(response.statusCode).toBe(401);
    await harness.close();
  });
});
