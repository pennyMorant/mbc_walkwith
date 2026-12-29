export function membershipKey(groupId: string, userId: string) {
  return `${groupId}:${userId}`;
}
