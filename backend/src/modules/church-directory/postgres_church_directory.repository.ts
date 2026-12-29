import type {
  DirectoryAccount,
  DirectoryHouseholdContent,
  DirectoryImportResult,
  MyDirectoryPrivacyRequest
} from "@mbc/api-contracts";
import { and, asc, eq, inArray, notInArray, sql } from "drizzle-orm";

import type {
  AppDb,
  AppDbOrTransaction,
  AppTransaction
} from "../../shared/db/client.js";
import {
  churchDirectoryHouseholds,
  churchDirectoryImports,
  churchDirectoryPeople,
  churchDirectoryPhotos
} from "../../shared/db/schema/church_directory.js";
import { mediaObjectCleanupTasks } from "../../shared/db/schema/media.js";
import { users } from "../../shared/db/schema/members.js";
import type {
  ClientRequest,
  ClientRequestResult
} from "../../shared/idempotency/client_request.js";
import { untouchedCleanupTask } from "../../shared/object_cleanup/postgres_cleanup_claim.js";
import type { AuditLogInput } from "../audit/audit.repository.js";
import { PostgresAuditRepository } from "../audit/postgres-audit.repository.js";
import { schedulePostgresMediaCleanup } from "../media/postgres_media_cleanup.repository.js";
import type {
  ChurchDirectoryRepository,
  DirectoryAudit,
  DirectoryHouseholdRecord,
  DirectoryLinkResult,
  DirectoryPersonRecord,
  DirectoryPhotoOwner,
  DirectoryPhotoRecord,
  LeftPhoto
} from "./church_directory.repository.js";
import {
  photoIdsOf,
  savedHousehold,
  unlinkedPerson,
  withPerson,
  withPhoto
} from "./directory_household.js";

const households = churchDirectoryHouseholds;
const people = churchDirectoryPeople;
const photos = churchDirectoryPhotos;

export class PostgresChurchDirectoryRepository
  implements ChurchDirectoryRepository
{
  constructor(private readonly db: AppDb) {}

  // One snapshot, so a household never comes with another version's people.
  list() {
    return this.db.transaction((transaction) => readHouseholds(transaction), {
      isolationLevel: "repeatable read",
      accessMode: "read only"
    });
  }

  async accountsByProvedEmail(emails: string[]) {
    if (emails.length === 0) return new Map<string, DirectoryAccount>();
    const rows = await this.db
      .select({
        id: users.id,
        displayName: users.displayName,
        email: users.email
      })
      .from(users)
      .where(
        and(
          inArray(sql`lower(${users.email})`, emails),
          eq(users.verifiedEmail, users.email),
          inArray(users.status, ["active", "pending"])
        )
      );
    return new Map(rows.map((row) => [row.email.toLowerCase(), row]));
  }

  save(
    householdId: string,
    content: DirectoryHouseholdContent,
    expectedRevision: number,
    audit: DirectoryAudit
  ) {
    return this.db.transaction(async (transaction) => {
      const before = await lockHousehold(transaction, householdId);
      if ((before?.revision ?? 0) !== expectedRevision) return null;
      const after = savedHousehold(householdId, before, content);
      if (!after) return null;
      if (!before && !(await insertHouseholds(transaction, [after]))) {
        return null;
      }
      // First, as a person taken out takes the photo's row along.
      const left = await finish(transaction, before, after, audit);
      if (before) await storeHousehold(transaction, after);
      return left;
    });
  }

  remove(householdId: string, expectedRevision: number, audit: DirectoryAudit) {
    return this.db.transaction(async (transaction) => {
      const before = await lockHousehold(transaction, householdId);
      if (!before || before.revision !== expectedRevision) return null;
      const left = await finish(transaction, before, null, audit);
      await transaction
        .delete(households)
        .where(eq(households.id, householdId));
      return left;
    });
  }

  importHouseholds(
    request: ClientRequest,
    contents: DirectoryHouseholdContent[],
    audit: (result: DirectoryImportResult) => AuditLogInput
  ): Promise<ClientRequestResult<DirectoryImportResult>> {
    return this.db.transaction(async (transaction) => {
      const result = {
        householdCount: contents.length,
        personCount: contents.reduce((sum, item) => sum + item.people.length, 0)
      };
      // A copy sent at the same time waits here until the first commits.
      const [added] = await transaction
        .insert(churchDirectoryImports)
        .values({ id: request.id, requestHash: request.requestHash, ...result })
        .onConflictDoNothing()
        .returning();
      if (!added) {
        const [earlier] = await transaction
          .select()
          .from(churchDirectoryImports)
          .where(eq(churchDirectoryImports.id, request.id));
        return {
          status: "earlier" as const,
          requestHash: earlier!.requestHash,
          value: {
            householdCount: earlier!.householdCount,
            personCount: earlier!.personCount
          }
        };
      }
      const records = contents.map(
        (content) => savedHousehold(crypto.randomUUID(), null, content)!
      );
      for (let at = 0; at < records.length; at += 200) {
        await insertHouseholds(transaction, records.slice(at, at + 200));
      }
      await new PostgresAuditRepository(transaction).record(audit(result));
      return { status: "created" as const, value: result };
    });
  }

  async findPhoto(photoId: string) {
    const [row] = await this.db
      .select()
      .from(photos)
      .where(eq(photos.id, photoId));
    return row ?? null;
  }

  savePhoto(
    photo: DirectoryPhotoRecord,
    cleanupTaskId: string,
    audit: DirectoryAudit
  ) {
    return this.db.transaction(async (transaction) => {
      const before = await lockHousehold(transaction, photo.householdId);
      const after = before && withPhoto(before, photo, photo.id);
      if (!after) return null;
      const bound = await transaction
        .delete(mediaObjectCleanupTasks)
        .where(
          and(
            eq(mediaObjectCleanupTasks.id, cleanupTaskId),
            untouchedCleanupTask(mediaObjectCleanupTasks),
            eq(mediaObjectCleanupTasks.storageKey, photo.storageKey)
          )
        )
        .returning({ id: mediaObjectCleanupTasks.id });
      if (bound.length === 0) {
        throw new Error("The photo's cleanup task was not found in binding.");
      }
      const left = await finish(transaction, before, after, audit);
      await transaction.insert(photos).values(photo);
      return left;
    });
  }

  removePhoto(owner: DirectoryPhotoOwner, audit: DirectoryAudit) {
    return this.db.transaction(async (transaction) => {
      const before = await lockHousehold(transaction, owner.householdId);
      const after = before && withPhoto(before, owner, null);
      if (!after || photoIdsOf(after).length === photoIdsOf(before).length) {
        return [];
      }
      return finish(transaction, before, after, audit);
    });
  }

  async link(
    personId: string,
    memberId: string | null,
    audit: DirectoryAudit
  ): Promise<DirectoryLinkResult> {
    return this.db.transaction(async (transaction) => {
      // The account first, as its deletion does: two links to one account
      // wait for each other, and one being deleted is gone or not yet.
      const [account = null] =
        memberId === null
          ? []
          : await transaction
              .select({
                id: users.id,
                displayName: users.displayName,
                email: users.email
              })
              .from(users)
              .where(eq(users.id, memberId))
              .for("update");
      const found = await lockHouseholdOf(transaction, eq(people.id, personId));
      if (!found) return "person_missing";
      const { household: before, person } = found;
      if (memberId !== null && person.isChild) return "person_is_child";
      if ((person.account?.id ?? null) === memberId) return "saved";
      if (memberId !== null) {
        if (!account) return "account_missing";
        const [taken] = await transaction
          .select({ id: people.id })
          .from(people)
          .where(eq(people.linkedUserId, memberId));
        if (taken) return "account_taken";
      }
      const after = withPerson(before, { ...unlinkedPerson(person), account });
      await storeHousehold(transaction, after);
      await finish(transaction, before, after, audit);
      return "saved";
    });
  }

  savePrivacy(
    memberId: string,
    choices: MyDirectoryPrivacyRequest,
    audit: DirectoryAudit
  ): Promise<boolean> {
    return this.db.transaction(async (transaction) => {
      const found = await lockHouseholdOf(
        transaction,
        eq(people.linkedUserId, memberId)
      );
      if (!found) return false;
      const person = {
        ...found.person,
        hidesPhone: choices.hidesPhone ?? found.person.hidesPhone,
        hidesEmail: choices.hidesEmail ?? found.person.hidesEmail
      };
      // Not a new revision: an editor's save keeps these choices.
      await transaction
        .update(people)
        .set({ hidesPhone: person.hidesPhone, hidesEmail: person.hidesEmail })
        .where(eq(people.id, person.id));
      await finish(
        transaction,
        found.household,
        withPerson(found.household, person),
        audit
      );
      return true;
    });
  }
}

/**
 * Before a member's account is deleted: the person stays in the church's
 * directory without it, and members no longer see them.
 */
export async function endDirectoryLinkOf(
  transaction: AppTransaction,
  memberId: string
) {
  const found = await lockHouseholdOf(
    transaction,
    eq(people.linkedUserId, memberId)
  );
  if (!found) return;
  await storeHousehold(
    transaction,
    withPerson(found.household, {
      ...unlinkedPerson(found.person),
      isShown: false
    })
  );
}

async function readHouseholds(
  db: AppDbOrTransaction,
  householdId?: string
): Promise<DirectoryHouseholdRecord[]> {
  const ofHousehold = <T>(column: T) =>
    householdId ? sql`${column} = ${householdId}` : undefined;
  const rows = await db
    .select()
    .from(households)
    .where(ofHousehold(households.id));
  const photoRows = await db
    .select()
    .from(photos)
    .where(ofHousehold(photos.householdId));
  const personRows = await db
    .select({
      person: people,
      account: {
        id: users.id,
        displayName: users.displayName,
        email: users.email
      }
    })
    .from(people)
    .leftJoin(users, eq(users.id, people.linkedUserId))
    .where(ofHousehold(people.householdId))
    .orderBy(asc(people.position));
  const familyPhotos = new Map<string, string>();
  const personPhotos = new Map<string, string>();
  for (const photo of photoRows) {
    if (photo.personId) personPhotos.set(photo.personId, photo.id);
    else familyPhotos.set(photo.householdId, photo.id);
  }
  const peopleOf = new Map<string, DirectoryPersonRecord[]>();
  for (const { person, account } of personRows) {
    const { householdId: owner, position: _, linkedUserId: __, ...fields } =
      person;
    peopleOf.set(owner, [
      ...(peopleOf.get(owner) ?? []),
      { ...fields, photoId: personPhotos.get(person.id) ?? null, account }
    ]);
  }
  return rows.map(({ updatedAt, ...row }) => ({
    ...row,
    photoId: familyPhotos.get(row.id) ?? null,
    people: peopleOf.get(row.id) ?? [],
    updatedAt: updatedAt.toISOString()
  }));
}

/** Every change of a household waits for its row. */
async function lockHousehold(transaction: AppTransaction, id: string) {
  const [locked] = await transaction
    .select({ id: households.id })
    .from(households)
    .where(eq(households.id, id))
    .for("update");
  if (!locked) return null;
  return (await readHouseholds(transaction, id))[0]!;
}

async function lockHouseholdOf(
  transaction: AppTransaction,
  condition: ReturnType<typeof eq>
) {
  const [row] = await transaction
    .select({ householdId: people.householdId, id: people.id })
    .from(people)
    .where(condition);
  const household = row && (await lockHousehold(transaction, row.householdId));
  // Taken out, or linked to someone else, while this waited for the lock.
  const [still] = household
    ? await transaction.select({ id: people.id }).from(people).where(condition)
    : [];
  const person = household?.people.find(({ id }) => id === still?.id);
  return household && person ? { household, person } : null;
}

/** False when one of them is there already. */
async function insertHouseholds(
  transaction: AppTransaction,
  records: DirectoryHouseholdRecord[]
) {
  const inserted = await transaction
    .insert(households)
    .values(
      records.map(({ id, city, revision }) => ({ id, city, revision }))
    )
    .onConflictDoNothing()
    .returning({ id: households.id });
  if (inserted.length < records.length) return false;
  await transaction.insert(people).values(records.flatMap(personRowsOf));
  return true;
}

async function storeHousehold(
  transaction: AppTransaction,
  after: DirectoryHouseholdRecord
) {
  await transaction
    .update(households)
    .set({
      city: after.city,
      revision: after.revision,
      updatedAt: new Date()
    })
    .where(eq(households.id, after.id));
  const rows = personRowsOf(after);
  await transaction.delete(people).where(
    and(
      eq(people.householdId, after.id),
      notInArray(
        people.id,
        rows.map(({ id }) => id)
      )
    )
  );
  for (const row of rows) {
    await transaction
      .insert(people)
      .values(row)
      .onConflictDoUpdate({ target: people.id, set: row });
  }
}

function personRowsOf(household: DirectoryHouseholdRecord) {
  return household.people.map(
    ({ photoId: _, account, ...person }, position) => ({
      ...person,
      householdId: household.id,
      position,
      linkedUserId: account?.id ?? null
    })
  );
}

/**
 * Drops the photos the change leaves behind, and records it. Before the
 * people are stored: a photo's row goes with its person.
 */
async function finish(
  transaction: AppTransaction,
  before: DirectoryHouseholdRecord | null,
  after: DirectoryHouseholdRecord | null,
  audit: DirectoryAudit
): Promise<LeftPhoto[]> {
  const kept = new Set(photoIdsOf(after));
  const leftIds = photoIdsOf(before).filter((id) => !kept.has(id));
  const left =
    before && leftIds.length > 0
      ? await transaction
          .delete(photos)
          .where(inArray(photos.id, leftIds))
          .returning({ id: photos.id, storageKey: photos.storageKey })
      : [];
  for (const photo of left) {
    await schedulePostgresMediaCleanup(
      transaction,
      {
        mediaAssetId: photo.id,
        storageKey: photo.storageKey,
        reason: "relocated_source"
      },
      new Date()
    );
  }
  await new PostgresAuditRepository(transaction).record(audit(before, after));
  return left;
}
