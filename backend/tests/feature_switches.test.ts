import type { AppSetting } from "@mbc/api-contracts";
import { describe, expect, it } from "vitest";

import {
  FeatureSwitches,
  featureSwitchSettingKeys
} from "../src/modules/settings/feature_switches.js";
import { isAppError } from "../src/shared/http/app-error.js";
import { seedFeatureSwitches } from "./feature_switch_support.js";

function switchesWithValue(value: unknown, stored = true) {
  const reads: string[] = [];
  const switches = new FeatureSwitches({
    async getByKey(key: string): Promise<AppSetting | null> {
      reads.push(key);
      return stored
        ? {
            key,
            category: "features",
            label: key,
            description: "",
            value,
            updatedAt: "2026-01-01T00:00:00.000Z"
          }
        : null;
    }
  });
  return { switches, reads };
}

describe("FeatureSwitches", () => {
  it("reads every switch as on from the seed settings", async () => {
    const switches = seedFeatureSwitches();
    for (const feature of ["prayer", "giving"] as const) {
      expect(await switches.isEnabled(feature)).toBe(true);
    }
  });

  it("is on only for the boolean true and off for anything unreadable", async () => {
    const cases: [unknown, boolean][] = [
      [true, true],
      [false, false],
      ["true", false],
      [1, false],
      [null, false],
      [{ enabled: true }, false]
    ];
    for (const [value, enabled] of cases) {
      const { switches } = switchesWithValue(value);
      expect(await switches.isEnabled("prayer")).toBe(enabled);
    }
    const { switches: missing } = switchesWithValue(true, false);
    expect(await missing.isEnabled("giving")).toBe(false);
  });

  it("reads the setting on every call", async () => {
    const { switches, reads } = switchesWithValue(true);
    await switches.isEnabled("giving");
    await switches.assertEnabled("giving");
    expect(reads).toEqual([
      featureSwitchSettingKeys.giving,
      featureSwitchSettingKeys.giving
    ]);
  });

  it("refuses with feature_disabled naming the feature", async () => {
    const { switches } = switchesWithValue(false);
    const error = await switches.assertEnabled("giving").then(
      () => null,
      (thrown: unknown) => thrown
    );
    expect(isAppError(error)).toBe(true);
    expect(error).toMatchObject({
      code: "feature_disabled",
      category: "state_conflict",
      statusCode: 409,
      nextAction: "refresh",
      evidence: { feature: "giving", settingKey: "features.givingEnabled" }
    });
  });
});
