import type { GroupAttendance } from "@mbc/api-contracts";

type RosterMember = { userId: string; displayName: string };
type SavedMember = RosterMember & { present: boolean };

/** A meeting is one day: every time zone from UTC-11 to UTC+11 reads the same date. */
export function meetingTime(date: string) {
  return `${date}T12:00:00.000Z`;
}

/**
 * Who a meeting's attendance is taken for: everyone it was saved with, also
 * someone who has left since, then the group's members it does not hold yet.
 */
export function attendanceRoster(
  date: string,
  saved: SavedMember[],
  members: RosterMember[]
): GroupAttendance {
  const held = new Set(saved.map((member) => member.userId));
  return {
    date,
    saved: saved.length > 0,
    members: [
      ...saved,
      ...members
        .filter((member) => !held.has(member.userId))
        .map((member) => ({ ...member, present: false }))
    ].sort(
      (first, second) =>
        first.displayName.localeCompare(second.displayName) ||
        first.userId.localeCompare(second.userId)
    )
  };
}

/**
 * What saving a roster writes. A first save records everyone; a later one
 * adds someone who joined since only when they were there. A member who is
 * not on the roster refuses the save.
 */
export function attendanceToSave(
  roster: GroupAttendance,
  saved: SavedMember[],
  presentUserIds: string[]
): { members: SavedMember[] } | { unknownUserId: string } {
  const present = new Set(presentUserIds);
  const known = new Set(roster.members.map((member) => member.userId));
  const unknownUserId = presentUserIds.find((userId) => !known.has(userId));
  if (unknownUserId !== undefined) return { unknownUserId };
  const held = new Set(saved.map((member) => member.userId));
  return {
    members: roster.members
      .map((member) => ({ ...member, present: present.has(member.userId) }))
      .filter(
        (member) => !roster.saved || member.present || held.has(member.userId)
      )
  };
}
