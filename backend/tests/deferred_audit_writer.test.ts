import { describe, expect, it, vi } from "vitest";

import type { AuditLogInput } from "../src/modules/audit/audit.repository.js";
import {
  rememberEntries,
  withDeferredAudit
} from "../src/modules/audit/deferred_audit_writer.js";
import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";

const row: AuditLogInput = {
  actorUserId: "synthetic-actor",
  action: "synthetic.change",
  resourceType: "synthetic_resource",
  resourceId: "synthetic-1"
};

/**
 * In-memory repositories run a change and its audit rows the way a Postgres
 * transaction does: the rows are written only once the change finished, and
 * a failed change or audit write undoes the change.
 */
describe("withDeferredAudit", () => {
  it("writes the change's rows only after the change finished", async () => {
    const target = new InMemoryAuditRepository();
    const rollback = vi.fn();

    const result = await withDeferredAudit(
      target,
      async (audit) => {
        await audit.record(row);
        expect(target.logs).toHaveLength(0);
        return "changed";
      },
      rollback
    );

    expect(result).toBe("changed");
    expect(target.logs).toMatchObject([row]);
    expect(rollback).not.toHaveBeenCalled();
  });

  it("drops the rows and rolls back when the change fails", async () => {
    const target = new InMemoryAuditRepository();
    const rollback = vi.fn();

    await expect(
      withDeferredAudit(
        target,
        async (audit) => {
          await audit.record(row);
          throw new Error("change refused");
        },
        rollback
      )
    ).rejects.toThrow("change refused");

    expect(target.logs).toHaveLength(0);
    expect(rollback).toHaveBeenCalledOnce();
  });

  it("rolls the change back when writing its audit row fails", async () => {
    const rollback = vi.fn();
    const target = {
      record: vi.fn(),
      recordAll: vi.fn().mockRejectedValue(new Error("audit store unavailable"))
    };

    await expect(
      withDeferredAudit(
        target,
        async (audit) => {
          await audit.record(row);
          return "changed";
        },
        rollback
      )
    ).rejects.toThrow("audit store unavailable");

    expect(target.recordAll).toHaveBeenCalledWith([row]);
    expect(rollback).toHaveBeenCalledOnce();
  });

  it("writes none of the change's rows when one of them fails", async () => {
    const target = new InMemoryAuditRepository();
    const rollback = vi.fn();
    const secondRow = { ...row, action: "synthetic.second_change" };
    const writeRow = InMemoryAuditRepository.prototype.record;
    // The first row is written, the second fails.
    const write = vi
      .spyOn(InMemoryAuditRepository.prototype, "record")
      .mockImplementationOnce(writeRow)
      .mockRejectedValueOnce(new Error("audit store unavailable"));

    try {
      await expect(
        withDeferredAudit(
          target,
          async (audit) => {
            await audit.record(row);
            await audit.record(secondRow);
            return "changed";
          },
          rollback
        )
      ).rejects.toThrow("audit store unavailable");
      expect(write).toHaveBeenCalledTimes(2);
    } finally {
      write.mockRestore();
    }

    expect(target.logs).toHaveLength(0);
    expect(rollback).toHaveBeenCalledOnce();
  });
});

describe("rememberEntries", () => {
  it("puts back only the remembered entries as they were", () => {
    const entries = new Map([
      ["a1", { owner: "a", value: 1 }],
      ["a2", { owner: "a", value: 2 }],
      ["b1", { owner: "b", value: 1 }]
    ]);
    const rollback = rememberEntries(entries, (entry) => entry.owner === "a");

    entries.set("a1", { owner: "a", value: 10 });
    entries.delete("a2");
    entries.set("a3", { owner: "a", value: 3 });
    entries.set("b1", { owner: "b", value: 10 });
    rollback();

    expect(Object.fromEntries(entries)).toEqual({
      a1: { owner: "a", value: 1 },
      a2: { owner: "a", value: 2 },
      b1: { owner: "b", value: 10 }
    });
  });
});
