import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  aiResourceReferenceSchema,
  localizedResourceTypeSchema,
  type AuditLog
} from "@mbc/api-contracts";
import { describe, expect, it } from "vitest";

import {
  auditLogForRole,
  hasAuditDetailRule
} from "../src/modules/audit/audit_detail_access.js";

const modules = join(import.meta.dirname, "../src/modules");

describe("audit detail rules", () => {
  it("name every record type an audit row is written with", () => {
    const types = readdirSync(modules, { recursive: true, encoding: "utf8" })
      .filter((file) => file.endsWith(".ts"))
      .flatMap((file) =>
        [
          ...readFileSync(join(modules, file), "utf8").matchAll(
            /actorUserId[^}]*?resourceType: "([a-z_]+)"/g
          )
        ].map((match) => match[1]!)
      );
    expect(types.length).toBeGreaterThan(40);
    // An AI task or a translation is audited under its resource's type.
    types.push(
      ...aiResourceReferenceSchema.shape.resourceType.removeDefault().options,
      ...localizedResourceTypeSchema.options
    );
    expect([...new Set(types)].filter((type) => !hasAuditDetailRule(type))).toEqual(
      []
    );
  });

  it("show no detail of a type without a rule, not even to an owner", () => {
    const row: AuditLog = {
      id: "row",
      actorUserId: null,
      action: "synthetic.change",
      resourceType: "synthetic_type",
      resourceId: "record",
      beforeJson: null,
      afterJson: { amountCents: 1 },
      createdAt: "2031-01-01T00:00:00.000Z"
    };
    expect(auditLogForRole(row, "owner")).toEqual({ ...row, afterJson: null });
  });
});
