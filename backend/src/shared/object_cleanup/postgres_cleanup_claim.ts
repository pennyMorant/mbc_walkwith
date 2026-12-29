import { and, asc, eq, isNull, lte, ne, or, sql, type SQL } from "drizzle-orm";
import type { AnyPgColumn, PgTable } from "drizzle-orm/pg-core";

import type { AppDb } from "../db/client.js";
import type { CleanupClaimTarget } from "./object_cleanup_task.js";

export type CleanupTaskTable = PgTable & {
  id: AnyPgColumn;
  reason: AnyPgColumn;
  status: AnyPgColumn;
  nextAttemptAt: AnyPgColumn;
  claimedUntil: AnyPgColumn;
};

type ClaimInput<Reason extends string> = {
  table: CleanupTaskTable;
  objectKey: AnyPgColumn;
  /** The columns that hold the keys of bound objects. */
  boundKeys: [AnyPgColumn, ...AnyPgColumn[]];
  target: CleanupClaimTarget<Reason>;
  now: Date;
  claimedUntil: Date;
};

/**
 * Claims one task for a deletion attempt and returns its id. Processes that
 * claim at the same time get different tasks, and a task whose object is in
 * use is removed instead: its object must stay.
 *
 * Whether the object is in use is read after the task's row is locked, in a
 * new snapshot. A change that binds the object removes its unclaimed task in
 * its own transaction, so either that change committed and the task is gone,
 * or it waits for this lock, finds the task claimed, and rolls back.
 */
export function claimPostgresCleanupTask<Reason extends string>(
  db: AppDb,
  { table, objectKey, boundKeys, target, now, claimedUntil }: ClaimInput<Reason>
): Promise<string | null> {
  return db.transaction(async (transaction) => {
    for (;;) {
      const [task] = await transaction
        .select({ id: table.id, key: objectKey })
        .from(table)
        .where(
          and(
            ne(table.status, "succeeded"),
            or(isNull(table.claimedUntil), lte(table.claimedUntil, now)),
            targetCondition(table, objectKey, target, now)
          )
        )
        .orderBy(asc(table.nextAttemptAt))
        .limit(1)
        .for("update", { skipLocked: true });
      if (!task) {
        return null;
      }
      const { rows } = await transaction.execute<{ bound: boolean }>(
        sql`select ${sql.join(
          boundKeys.map(
            (key) =>
              sql`exists (select 1 from ${key.table} where ${key} = ${task.key})`
          ),
          sql` or `
        )} as bound`
      );
      if (!rows[0]!.bound) {
        await transaction.execute(
          sql`update ${table} set "claimed_until" = ${claimedUntil.toISOString()} where ${table.id} = ${task.id}`
        );
        return task.id as string;
      }
      await transaction.delete(table).where(eq(table.id, task.id));
    }
  });
}

/** A task still as its upload scheduled it: no attempt has claimed it. */
export function untouchedCleanupTask(table: CleanupTaskTable): SQL {
  return and(eq(table.status, "pending"), isNull(table.claimedUntil))!;
}

function targetCondition<Reason extends string>(
  table: CleanupTaskTable,
  objectKey: AnyPgColumn,
  target: CleanupClaimTarget<Reason>,
  now: Date
) {
  if ("due" in target) {
    return lte(table.nextAttemptAt, now);
  }
  if ("id" in target) {
    return and(
      eq(table.id, target.id),
      or(eq(table.status, "failed"), lte(table.nextAttemptAt, now))
    );
  }
  return and(eq(objectKey, target.key), eq(table.reason, target.reason));
}
