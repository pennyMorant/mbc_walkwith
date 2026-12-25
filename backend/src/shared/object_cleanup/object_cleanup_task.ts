/**
 * Rules shared by the object cleanup tasks (media objects, sermon audio). A
 * task names one stored object to delete. The request that schedules it
 * tries once; the retry scheduler and the admin retry the rest.
 *
 * Every attempt claims its task first, so no two attempts, requests or API
 * processes delete the same object at once, and a claimed task can no longer
 * be bound: an object whose deletion may have started never comes into use.
 */
export type CleanupClaimTarget<Reason extends string> =
  // The task that has been due longest.
  | { due: true }
  // An admin's retry: a failed task, or a pending one that is due.
  | { id: string }
  // The owner of the change that made the object useless, right away.
  | { key: string; reason: Reason };

/** Backend-only fields of a task; no API or audit projection has them. */
export type CleanupTaskSchedule = {
  nextAttemptAt: string;
  // Set while an attempt runs. An attempt that never finished leaves it
  // behind; the task can be claimed again after this time.
  claimedUntil: string | null;
};

export type CleanupAttemptResult = {
  succeeded: boolean;
  error: string | null;
  nextAttemptAt: Date;
};

// How long a new upload may take to be bound before its object counts as
// abandoned.
const bindingGraceMs = 15 * 60 * 1000;
const claimMs = 5 * 60 * 1000;
const firstRetryDelayMs = 60 * 1000;
const longestRetryDelayMs = 6 * 60 * 60 * 1000;

/**
 * A store that has not answered an upload or a copy by then is given up, so
 * a new object is bound or discarded well before its task comes due.
 */
export const objectStoreTimeoutMs = bindingGraceMs / 2;

/** A deletion is abandoned well before its claim ends. */
export const objectDeleteTimeoutMs = 30 * 1000;

export function firstCleanupAttemptAt(reason: string, now: Date) {
  return reason === "unbound_upload"
    ? new Date(now.getTime() + bindingGraceMs)
    : now;
}

export function cleanupClaimEnd(now: Date) {
  return new Date(now.getTime() + claimMs);
}

/** Doubles from a minute to six hours, and stays there until it succeeds. */
export function nextCleanupAttemptAt(failedAttempts: number, now: Date) {
  const doublings = Math.min(Math.max(failedAttempts, 1) - 1, 16);
  return new Date(
    now.getTime() +
      Math.min(firstRetryDelayMs * 2 ** doublings, longestRetryDelayMs)
  );
}

export function isCleanupClaimed(
  task: Pick<CleanupTaskSchedule, "claimedUntil">,
  now: Date
) {
  return task.claimedUntil !== null && new Date(task.claimedUntil) > now;
}

/** Whether an admin's retry may attempt the task now. */
export function isCleanupRetryable(
  task: CleanupTaskSchedule & { status: string },
  now: Date
) {
  return (
    !isCleanupClaimed(task, now) &&
    (task.status === "failed" ||
      (task.status === "pending" && new Date(task.nextAttemptAt) <= now))
  );
}

export function cleanupRetryAvailableAt(task: CleanupTaskSchedule, now: Date) {
  return isCleanupClaimed(task, now) ? task.claimedUntil! : task.nextAttemptAt;
}

/** The in-memory form of claimPostgresCleanupTask's conditions. */
export function isCleanupClaimable<Reason extends string>(
  task: CleanupTaskSchedule & {
    id: string;
    key: string;
    reason: string;
    status: string;
  },
  target: CleanupClaimTarget<Reason>,
  now: Date
) {
  if (task.status === "succeeded" || isCleanupClaimed(task, now)) {
    return false;
  }
  if ("due" in target) {
    return new Date(task.nextAttemptAt) <= now;
  }
  if ("id" in target) {
    return task.id === target.id && isCleanupRetryable(task, now);
  }
  return task.key === target.key && task.reason === target.reason;
}
