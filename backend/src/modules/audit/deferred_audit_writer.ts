import type { AuditLogInput, AuditLogWriter } from "./audit.repository.js";

/**
 * Runs an in-memory change the way a Postgres transaction runs a change and
 * its audit rows. The rows the change records are held until it finishes and
 * only then written to target, all of them or none (`recordAll`); when the
 * change throws or writing the rows fails, rollback undoes the change and the
 * error is rethrown. A change that fails leaves no audit row behind, and a
 * failed audit leaves no change and none of its rows.
 */
export async function withDeferredAudit<T>(
  target: AuditLogWriter,
  change: (audit: AuditLogWriter) => Promise<T>,
  rollback: () => void
): Promise<T> {
  const pending: AuditLogInput[] = [];
  try {
    const result = await change({
      record: async (input) => {
        pending.push(input);
      },
      recordAll: async (inputs) => {
        pending.push(...inputs);
      }
    });
    await target.recordAll(pending);
    return result;
  } catch (error) {
    rollback();
    throw error;
  }
}

/**
 * Remembers the entries of an in-memory map that a change may touch (those
 * belonging returns true for) and returns the rollback that puts them back:
 * entries the change added are removed, changed or removed ones restored.
 */
export function rememberEntries<K, V>(
  map: Map<K, V>,
  belongs: (value: V, key: K) => boolean
): () => void {
  const before = [...map].filter(([key, value]) => belongs(value, key));
  return () => {
    for (const [key, value] of map) {
      if (belongs(value, key)) {
        map.delete(key);
      }
    }
    for (const [key, value] of before) {
      map.set(key, value);
    }
  };
}
