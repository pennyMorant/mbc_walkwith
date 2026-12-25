type Registration<Time> = { revokedAt: Time | null; lastSeenAt: Time };

/**
 * An installation has one guest registration at most. Whether the one it has
 * stays when a member's registration of the same installation is unlinked,
 * rather than being replaced by it: a revoked registration never replaces
 * one, and of two active ones the last seen has the current push token.
 */
export function keepsGuestDevice<Time extends string | Date>(
  member: Registration<Time>,
  guest: Registration<Time> | undefined
): boolean {
  return (
    guest !== undefined &&
    (member.revokedAt !== null ||
      (guest.revokedAt === null && guest.lastSeenAt > member.lastSeenAt))
  );
}
