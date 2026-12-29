import { randomUUID } from "node:crypto";
import {
  memberCreateRequestSchema,
  ministryGroupCreateRequestSchema
} from "@mbc/api-contracts";
import { afterAll, describe, expect, it } from "vitest";

import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import { GroupService } from "../src/modules/groups/group.service.js";
import { InMemoryGroupRepository } from "../src/modules/groups/in-memory-group.repository.js";
import { PostgresGroupRepository } from "../src/modules/groups/postgres-group.repository.js";
import { InMemoryMemberRepository } from "../src/modules/members/in-memory-member.repository.js";
import type { MemberRepository } from "../src/modules/members/member.repository.js";
import { PostgresMemberRepository } from "../src/modules/members/postgres-member.repository.js";
import { InMemoryServingRepository } from "../src/modules/serving/in-memory-serving.repository.js";
import { PostgresServingRepository } from "../src/modules/serving/postgres-serving.repository.js";
import { ServingService } from "../src/modules/serving/serving.service.js";
import { createManagedDb } from "../src/shared/db/client.js";
import { at, rolledBack } from "./list_pages_test_support.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const describeIfDatabase = testDatabaseUrl ? describe : describe.skip;

type Services = {
  members: MemberRepository;
  groups: GroupService;
  serving: ServingService;
};

type Member = Awaited<ReturnType<typeof newMember>>;

const materials = { exists: async () => true };

function inMemory(test: (services: Services) => Promise<void>) {
  const audit = new InMemoryAuditRepository();
  const members = new InMemoryMemberRepository(audit);
  return test({
    members,
    groups: new GroupService(
      new InMemoryGroupRepository(audit, members),
      materials
    ),
    serving: new ServingService(new InMemoryServingRepository(audit), members)
  });
}

async function newMember({ members }: Services, name: string) {
  return members.create(
    memberCreateRequestSchema.parse({
      clientRequestId: randomUUID(),
      email: `${randomUUID()}@example.com`,
      displayName: name
    })
  );
}

function newGroup({ groups }: Services, capacity: number | null = null) {
  return groups.create(
    ministryGroupCreateRequestSchema.parse({
      clientRequestId: randomUUID(),
      name: "Synthetic group",
      status: "active",
      visibility: "public",
      capacity
    }),
    null
  );
}

async function apply({ groups }: Services, groupId: string, member: Member) {
  const { application } = await groups.applyToGroup(
    groupId,
    { id: member.id, displayName: member.displayName, email: member.email },
    {}
  );
  return application;
}

async function join(services: Services, groupId: string, member: Member) {
  const application = await apply(services, groupId, member);
  await services.groups.reviewApplication(
    groupId,
    application.id,
    { status: "approved" },
    null
  );
}

async function newAssignment(services: Services, userId: string) {
  const { serving } = services;
  const team = await serving.createTeam(
    {
      clientRequestId: randomUUID(),
      name: "Synthetic team",
      description: "",
      status: "active"
    },
    null
  );
  const role = await serving.createRole(
    {
      clientRequestId: randomUUID(),
      teamId: team.id,
      name: "Synthetic role",
      description: "",
      status: "active"
    },
    null
  );
  const request = {
    clientRequestId: randomUUID(),
    teamId: team.id,
    roleId: role.id,
    userId,
    title: "Sunday service",
    startsAt: "2031-03-02T10:00:00.000Z",
    endsAt: "2031-03-02T11:00:00.000Z",
    location: "",
    status: "scheduled" as const,
    note: ""
  };
  return {
    team,
    request,
    assignment: await serving.createAssignment(request, null)
  };
}

function itKeepsMinistryRules(
  withServices: (test: (services: Services) => Promise<void>) => Promise<void>
) {
  it("starts an assignment over for another member", () =>
    withServices(async (services) => {
      const { serving } = services;
      const first = await newMember(services, "First Member");
      const second = await newMember(services, "Second Member");
      const { assignment } = await newAssignment(services, first.id);
      await serving.adminCheckInAssignment(
        assignment.id,
        { status: "checked_in", note: "" },
        null
      );
      await serving.updateAssignment(
        assignment.id,
        { status: "confirmed", responseNote: "A private answer" },
        null
      );

      // The same member keeps the answer.
      await expect(
        serving.updateAssignment(
          assignment.id,
          { userId: first.id, title: "Renamed" },
          null
        )
      ).resolves.toMatchObject({
        status: "confirmed",
        responseNote: "A private answer"
      });

      await expect(
        serving.updateAssignment(assignment.id, { userId: second.id }, null)
      ).resolves.toMatchObject({
        userId: second.id,
        memberDisplayName: "Second Member",
        status: "scheduled",
        responseNote: ""
      });
      // A first check-in needs no reason; correcting one does.
      await expect(
        serving.adminCheckInAssignment(
          assignment.id,
          { status: "missed", note: "" },
          null
        )
      ).resolves.toMatchObject({ userId: second.id, status: "missed" });
    }));

  it("shows an assignment under its team's current name", () =>
    withServices(async (services) => {
      const member = await newMember(services, "Synthetic Member");
      const { team, assignment } = await newAssignment(services, member.id);
      const name = `Renamed ${randomUUID()}`;
      await services.serving.updateTeam(team.id, { name }, null);
      const page = await services.serving.listAssignments({
        query: name,
        limit: 10
      });
      expect(page.items).toMatchObject([{ id: assignment.id, teamName: name }]);
    }));

  it("approves a leftover application of a leader without changing them", () =>
    withServices(async (services) => {
      const { groups } = services;
      const member = await newMember(services, "Synthetic Leader");
      const group = await newGroup(services, 1);
      const become = (status: "inactive" | "leader") =>
        groups.updateMembership(group.id, member.id, { status }, null);
      await join(services, group.id, member);
      await become("inactive");
      const application = await apply(services, group.id, member);
      await become("leader");

      await expect(
        groups.reviewApplication(
          group.id,
          application.id,
          { status: "approved" },
          null
        )
      ).resolves.toMatchObject({ application: { status: "approved" } });
      const memberships = await groups.listMemberships(group.id, { limit: 10 });
      expect(memberships.items).toMatchObject([
        { userId: member.id, status: "leader" }
      ]);
    }));

  it("points a member who left a group at one they are still in", () =>
    withServices(async (services) => {
      const { groups, members } = services;
      const member = await newMember(services, "Synthetic Member");
      const joined: string[] = [];
      for (const day of ["01", "02", "03"]) {
        const group = await newGroup(services);
        await at(`2031-03-${day}T10:00:00.000Z`, () =>
          join(services, group.id, member)
        );
        joined.push(group.id);
      }
      const groupAfterLeaving = async (groupId: string) => {
        await groups.updateMembership(
          groupId,
          member.id,
          { status: "inactive" },
          null
        );
        return (await members.getById(member.id))!.fellowshipGroupId;
      };
      const [first, second, third] = joined as [string, string, string];
      await expect(groupAfterLeaving(third)).resolves.toBe(second);
      await expect(groupAfterLeaving(first)).resolves.toBe(second);
      await expect(groupAfterLeaving(second)).resolves.toBeNull();
    }));

  it("adds a member directly, once, and brings back one who left", () =>
    withServices(async (services) => {
      const { groups, members } = services;
      const group = await newGroup(services, 1);
      const member = await newMember(services, "Synthetic Member");
      const add = (userId: string) => groups.addMember(group.id, { userId }, null);
      const first = await add(member.id);
      expect(first).toMatchObject({
        changed: true,
        previousStatus: null,
        membership: { status: "active", memberDisplayName: "Synthetic Member" }
      });
      expect((await members.getById(member.id))!.fellowshipGroupId).toBe(group.id);
      await groups.updateMembership(group.id, member.id, { status: "leader" }, null);
      expect(await add(member.id)).toMatchObject({
        changed: false,
        membership: { status: "leader" }
      });

      const other = await newMember(services, "Another Member");
      await expect(add(other.id)).rejects.toMatchObject({
        code: "group_capacity_full"
      });
      await groups.updateMembership(group.id, member.id, { status: "inactive" }, null);
      expect((await add(other.id)).changed).toBe(true);
      await groups.update(group.id, { capacity: null }, null);
      expect(await add(member.id)).toMatchObject({
        previousStatus: "inactive",
        membership: { status: "active" }
      });
      await expect(add(randomUUID())).rejects.toMatchObject({
        code: "group_member_projection_not_found"
      });
    }));

  it("takes a meeting's attendance for the whole group at once", () =>
    withServices(async (services) => {
      const { groups } = services;
      const group = await newGroup(services);
      const [ann, ben, cai] = await Promise.all(
        ["Ann", "Ben", "Cai"].map((name) => newMember(services, name))
      );
      for (const member of [ben!, ann!]) await join(services, group.id, member);
      const date = "2031-03-02";
      const there = (attendance: { members: { displayName: string; present: boolean }[] }) =>
        attendance.members.map(({ displayName, present }) => [displayName, present]);
      const read = () => groups.getAttendance(group.id, date);
      const save = (presentUserIds: string[], day = date) =>
        groups.saveAttendance(group.id, day, { presentUserIds }, null);

      expect(await read()).toMatchObject({ date, saved: false });
      expect(there(await read())).toEqual([["Ann", false], ["Ben", false]]);
      expect(there(await save([ben!.id]))).toEqual([["Ann", false], ["Ben", true]]);
      expect(await read()).toMatchObject({ saved: true });
      // Saved again, it is corrected, not added to.
      await save([ann!.id, ben!.id]);
      expect((await groups.listMeetings(group.id, { limit: 5 })).items).toEqual([
        { date, presentCount: 2, memberCount: 2 }
      ]);

      // Who joined since is added once ticked; who left stays on the record.
      await join(services, group.id, cai!);
      await groups.updateMembership(group.id, ann!.id, { status: "inactive" }, null);
      expect(there(await save([ann!.id]))).toEqual([
        ["Ann", true],
        ["Ben", false],
        ["Cai", false]
      ]);
      const [meeting] = (await groups.listMeetings(group.id, { limit: 5 })).items;
      expect(meeting).toMatchObject({ presentCount: 1, memberCount: 2 });
      await save([cai!.id]);
      expect(there(await read())).toEqual([
        ["Ann", false],
        ["Ben", false],
        ["Cai", true]
      ]);

      await expect(save([randomUUID()])).rejects.toMatchObject({
        code: "group_attendance_invalid"
      });
      await save([ben!.id], "2031-03-09");
      await save([], "2031-02-23");
      const pages = [];
      let cursor: string | undefined;
      do {
        const page = await groups.listMeetings(group.id, { limit: 1, cursor });
        pages.push(...page.items.map((item) => item.date));
        cursor = page.nextCursor ?? undefined;
      } while (cursor);
      expect(pages).toEqual(["2031-03-09", "2031-03-02", "2031-02-23"]);
    }));

  it("finds typed search signs only as themselves", () =>
    withServices(async (services) => {
      const { members } = services;
      const tag = randomUUID();
      const literal = await newMember(services, `${tag} 100%_a\\b`);
      await newMember(services, `${tag} 100 or a-b`);
      for (const query of [`${tag} 100%`, "%_a", "_a\\", "a\\b"]) {
        const page = await members.list({ query, limit: 100 });
        const found = page.items.filter((item) =>
          item.displayName.startsWith(tag)
        );
        expect(found.map((item) => item.id), query).toEqual([literal.id]);
      }
    }));
}

describe("ministry rules in memory", () => {
  itKeepsMinistryRules(inMemory);
});

describeIfDatabase("ministry rules in Postgres", () => {
  const managed = testDatabaseUrl ? createManagedDb(testDatabaseUrl) : null;
  afterAll(() => managed?.close());

  itKeepsMinistryRules((test) =>
    rolledBack(managed!.db, async (db) => {
      const members = new PostgresMemberRepository(db);
      await test({
        members,
        groups: new GroupService(
          new PostgresGroupRepository(db),
          materials
        ),
        serving: new ServingService(new PostgresServingRepository(db), members)
      });
    })
  );
});
