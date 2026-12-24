import { memberAuthMeResponseSchema } from "@mbc/api-contracts";
import { describe, expect, it } from "vitest";

import { nextMemberUpdatedAt } from "../src/modules/members/member_updated_at.js";
import { expectResponseData } from "./contract_assertions.js";
import { buildTestApp, loginMember } from "./route_test_harness.js";

/**
 * The App orders the answers to two profile saves sent together by
 * `updatedAt` (`MemberProfileSaveOrder`), so every save must answer with a
 * later time than the save before it, also within one millisecond.
 */
describe("member profile update order", () => {
  it("answers concurrent profile saves with distinct, increasing times, the later one holding both", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const member = await loginMember(app, {
      email: "profile-order@example.com",
      displayName: "Profile Order"
    });
    const headers = { authorization: `Bearer ${member.accessToken}` };
    const save = (payload: object) =>
      app.inject({ method: "PATCH", url: "/v1/member/profile", headers, payload });

    let previous = "";
    for (let run = 0; run < 50; run += 1) {
      const displayName = `Profile Order ${run}`;
      const appLocale = run % 2 === 0 ? "es" : "zh-Hans";
      const answers = (
        await Promise.all([save({ displayName }), save({ appLocale })])
      ).map((answer) => {
        expect(answer.statusCode).toBe(200);
        return expectResponseData(
          answer,
          memberAuthMeResponseSchema,
          "concurrent profile save"
        ).member;
      });

      const [earlier, later] = [...answers].sort((a, b) =>
        a.updatedAt.localeCompare(b.updatedAt)
      );
      expect(earlier!.updatedAt > previous, `run ${run}`).toBe(true);
      expect(later!.updatedAt > earlier!.updatedAt, `run ${run}`).toBe(true);
      expect(later).toMatchObject({ displayName, appLocale });
      previous = later!.updatedAt;
    }

    await harness.close();
  });
});

describe("nextMemberUpdatedAt", () => {
  it("is now, or a millisecond after the time it replaces when that is not earlier", () => {
    const now = new Date("2026-06-01T12:00:00.000Z");

    expect(
      nextMemberUpdatedAt(new Date("2026-06-01T11:59:59.999Z"), now)
    ).toEqual(now);
    expect(nextMemberUpdatedAt(now, now).toISOString()).toBe(
      "2026-06-01T12:00:00.001Z"
    );
    // A clock that stepped back still moves the time forward.
    expect(
      nextMemberUpdatedAt(new Date("2026-06-01T12:00:05.000Z"), now)
        .toISOString()
    ).toBe("2026-06-01T12:00:05.001Z");
  });
});
