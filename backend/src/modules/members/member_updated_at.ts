/**
 * The `updatedAt` a member update writes: now, or one millisecond after the
 * time it replaces when the clock has not moved past it (two updates in the
 * same millisecond, or a clock that stepped back). The App orders the
 * answers to concurrent profile saves by this time (`MemberProfileSaveOrder`),
 * so two updates of one member never answer with the same time.
 *
 * Times are whole milliseconds, as the API serialises them: Postgres keeps
 * microseconds, and two times apart by less than a millisecond would
 * serialise equal. The caller holds the member's row lock, so [previous] is
 * the time the last committed update wrote.
 */
export function nextMemberUpdatedAt(previous: Date, now = new Date()): Date {
  return new Date(
    Math.max(now.getTime(), Math.floor(previous.getTime()) + 1)
  );
}
