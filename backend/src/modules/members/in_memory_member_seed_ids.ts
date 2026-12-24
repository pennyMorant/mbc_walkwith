/**
 * Ids of the members and the annual statement the in-memory backend starts
 * with. They are UUIDs like real ids, so admin routes that check an id's
 * shape (member detail, statement view and download) accept them. Seeds and
 * tests import them from here instead of repeating the strings.
 */
export const seedMemberIds = {
  lee: "6f1c2a7e-4b3d-4e5f-9a1b-2c3d4e5f6a01",
  chan: "6f1c2a7e-4b3d-4e5f-9a1b-2c3d4e5f6a02"
} as const;

export const seedStatementId = "6f1c2a7e-4b3d-4e5f-9a1b-2c3d4e5f6b01";
