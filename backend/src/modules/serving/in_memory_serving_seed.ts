import type {
  ServingAssignment,
  ServingRole,
  ServingTeam
} from "@mbc/api-contracts";

import { seedMemberIds } from "../members/in_memory_member_seed_ids.js";

export const inMemoryServingTeamSeed: ServingTeam[] = [
  {
    id: "hospitality-team",
    name: "Hospitality",
    description: "Welcome and ushering team.",
    status: "active",
    createdAt: "2026-05-01T18:00:00.000Z",
    updatedAt: "2026-05-01T18:00:00.000Z"
  }
];

export const inMemoryServingRoleSeed: ServingRole[] = [
  {
    id: "usher-role",
    teamId: "hospitality-team",
    name: "Usher",
    description: "Welcome people and help with seating.",
    status: "active",
    createdAt: "2026-05-01T18:00:00.000Z",
    updatedAt: "2026-05-01T18:00:00.000Z"
  }
];

export const inMemoryServingAssignmentSeed: ServingAssignment[] = [
  {
    id: "usher-assignment",
    teamId: "hospitality-team",
    teamName: "Hospitality",
    roleId: "usher-role",
    roleName: "Usher",
    userId: seedMemberIds.lee,
    memberDisplayName: "Alex Lee",
    memberEmail: "alex.lee@example.com",
    title: "Sunday worship usher",
    startsAt: "2026-06-28T16:30:00.000Z",
    endsAt: "2026-06-28T18:30:00.000Z",
    location: "Main Sanctuary",
    status: "scheduled",
    note: "",
    responseNote: "",
    createdAt: "2026-05-01T18:00:00.000Z",
    updatedAt: "2026-05-01T18:00:00.000Z"
  }
];
