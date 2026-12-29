import type { AuditLog } from "@mbc/api-contracts";
import { describe, expect, test } from "bun:test";

import { noFilters } from "./support/no_filters";
import { renderComponent } from "./support/render_vue";

const { default: AuditLogResults } = await import(
  "../src/features/audit/components/AuditLogResults.vue"
);
const { useI18n } = await import("../src/core/i18n/i18n");
const { auditMessages, auditVerbs } = await import("../src/core/i18n/audit_messages");
const {
  auditActionItems,
  auditActionLabel,
  auditActorLabel,
  auditRecordTypeItems,
  auditRecordTypeLabel
} = await import("../src/features/audit/audit_presenters");

const log = (overrides: Partial<AuditLog>): AuditLog => ({
  id: "audit-1",
  actorUserId: "1516f3de-0000-4000-8000-000000000001",
  action: "sermon.update",
  resourceType: "sermon",
  resourceId: "sermon-1",
  beforeJson: null,
  afterJson: null,
  createdAt: "2026-05-10T10:00:00.000Z",
  ...overrides
});

// Audit entries read as what was done, to which kind of record, by whom;
// not as "sermon.update", "prayer_request" and an account uuid.
describe("audit log names", () => {
  test("rows name the action, record type and actor", async () => {
    useI18n().setLocale("en");
    const html = await renderComponent(AuditLogResults, {
      props: {
        logs: [
          log({}),
          log({
            id: "audit-2",
            action: "prayer_request.list",
            resourceType: "prayer_request",
            resourceId: "list",
            actorUserId: "admin-1"
          })
        ],
        filterState: noFilters(),
        pending: false,
        errorMessage: "",
        actorNames: new Map([["admin-1", "Ruth Park"]])
      }
    });
    expect(html).toContain("Updated");
    expect(html).toContain("Viewed the list");
    expect(html).toContain("Prayer request");
    expect(html).toContain("Ruth Park");
    expect(html).toContain("Account 1516f3de");
    expect(html).not.toContain("sermon.update");
    expect(html).not.toContain("prayer_request.list");
    expect(html).not.toContain("1516f3de-0000");
    // Record ids stay in the drawer, where they can be copied.
    expect(html).not.toContain("sermon-1");
    expect(html).not.toMatch(/>\s*list\s*</);

    useI18n().setLocale("zh-Hans");
    const chinese = await renderComponent(AuditLogResults, {
      props: { filterState: noFilters(), logs: [log({})], pending: false, errorMessage: "", actorNames: new Map() }
    });
    expect(chinese).toContain("更新");
    expect(chinese).toContain("讲道");
    expect(chinese).toContain("账号 1516f3de");
    useI18n().setLocale("en");
  });

  test("the drawer shows a record id only for an entry about one record", async () => {
    const { auditRecordId } = await import("../src/features/audit/audit_presenters");
    expect(auditRecordId({ resourceId: "sermon-1" })).toBe("sermon-1");
    expect(auditRecordId({ resourceId: "list" })).toBe("");
  });

  test("unknown codes read as a phrase, whole codes win over the verb", () => {
    useI18n().setLocale("en");
    const t = useI18n().t;
    expect(auditActionLabel(t, "sermon.reticulate_splines")).toBe("Sermon reticulate splines");
    expect(auditActionLabel(t, "giving.statement.download")).toBe("Downloaded");
    expect(auditActionLabel(t, "admin.user.reset_password")).toBe("Reset a password");
    expect(auditActionLabel(t, "admin.user.change_password")).toBe("Changed their own password");
    expect(auditRecordTypeLabel(t, "admin_user")).toBe("Admin account");
    expect(auditRecordTypeLabel(t, "mystery_box")).toBe("Mystery box");
    expect(auditActorLabel(t, { actorUserId: null }, new Map())).toBe("System");
  });

  test("filters offer names and send what the audit API matches", () => {
    useI18n().setLocale("en");
    const t = useI18n().t;
    const actions = auditActionItems(t);
    expect(actions.slice(0, 2)).toEqual([
      { title: "Changes only", value: "changes" },
      { title: "All, with views", value: "" }
    ]);
    expect(actions).toContainEqual({ title: "Published", value: ".publish" });
    const types = auditRecordTypeItems(t);
    expect(types).toContainEqual({ title: "Prayer request", value: "prayer_request" });
  });

  test("every action name is written in every admin language", () => {
    const english = Object.keys(auditMessages.en).sort();
    for (const verb of auditVerbs) expect(english).toContain(`auditLabel.verb.${verb}`);
    for (const locale of ["es", "zh-Hans", "zh-Hant"] as const) {
      expect(Object.keys(auditMessages[locale]).sort()).toEqual(english);
      for (const key of english) {
        expect(auditMessages[locale][key], `${locale} ${key}`).not.toBe(auditMessages.en[key]);
      }
    }
  });
});
