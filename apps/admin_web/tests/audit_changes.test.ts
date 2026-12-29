import { describe, expect, test } from "bun:test";

import "./support/english_copy";
import { useI18n } from "../src/core/i18n/i18n";
import {
  auditChanges,
  auditFieldLabel,
  auditHasBefore,
  auditValueText
} from "../src/features/audit/audit_changes";

const { t } = useI18n();

describe("what an audit entry changed", () => {
  test("a row for each field, the changed ones first, without ids", () => {
    const log = {
      beforeJson: { id: "1", title: "Lunch", status: "draft", groupId: "2" },
      afterJson: { id: "1", title: "Lunch", status: "published", groupId: "3" }
    };
    expect(auditHasBefore(log)).toBe(true);
    expect(auditChanges(log)).toEqual([
      { field: "status", before: "draft", after: "published", changed: true },
      { field: "title", before: "Lunch", after: "Lunch", changed: false }
    ]);
    expect(auditHasBefore({ beforeJson: null })).toBe(false);
    expect(auditChanges({ beforeJson: null, afterJson: null })).toEqual([]);
  });

  test("reads in words", () => {
    const text = (value: unknown) => auditValueText(t, "en", value);
    expect(auditFieldLabel(t, "startsAt")).toBe("Starts");
    expect(auditFieldLabel(t, "timeoutMs")).toBe("Timeout ms");
    expect([null, "", []].map(text)).toEqual(["—", "—", "—"]);
    expect(text(true)).toBe("Yes");
    expect(text("needs_review")).toBe("Needs review");
    expect(text("Grace & peace")).toBe("Grace & peace");
    expect(text(["owner", "viewer"])).toBe("Owner, View only");
    expect(text({ status: "draft", partySize: 2 })).toBe("Status: Draft; People coming: 2");
    expect(text("2026-06-20T20:30:00.000Z")).toContain("2026");
  });
});
