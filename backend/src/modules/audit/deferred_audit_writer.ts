import type { AuditLogInput, AuditLogWriter } from "./audit.repository.js";

/**
 * Runs an in-memory change the way a Postgres transaction runs a change and
 * its audit rows. The rows the change records are held until it finishes and
 * only then written to target; when the change throws or writing a row
 * fails, rollback undoes the change and the error is rethrown. A change that
 * fails leaves no audit row behind, and a failed audit leaves no change.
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
      }
    });
    for (const input of pending) {
      await target.record(input);
    }
    return result;
  } catch (error) {
    rollback();
    throw error;
  }
}
