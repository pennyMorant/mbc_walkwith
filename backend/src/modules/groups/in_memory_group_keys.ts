export function membershipKey(groupId: string, userId: string) {
  return `${groupId}:${userId}`;
}

export function attendanceKey(groupId: string, meetingDate: string, userId: string) {
  // The meeting as an instant, however the request wrote it, as Postgres
  // stores it.
  return `${groupId}:${new Date(meetingDate).getTime()}:${userId}`;
}
