import type {
  DirectoryAccount,
  DirectoryHouseholdContent,
  DirectoryImportResult,
  MyDirectoryPrivacyRequest
} from "@mbc/api-contracts";
import { randomUUID } from "node:crypto";

import type {
  ClientRequest,
  ClientRequestResult
} from "../../shared/idempotency/client_request.js";
import type { AuditLogInput, AuditLogWriter } from "../audit/audit.repository.js";
import {
  rememberEntries,
  withDeferredAudit
} from "../audit/deferred_audit_writer.js";
import type { InMemoryMediaCleanupRepository } from "../media/in_memory_media_cleanup.repository.js";
import type { MemberRepository } from "../members/member.repository.js";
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

export class InMemoryChurchDirectoryRepository
  implements ChurchDirectoryRepository
{
  private readonly households = new Map<string, DirectoryHouseholdRecord>();
  private readonly photos = new Map<string, DirectoryPhotoRecord>();
  private readonly imports = new Map<
    string,
    { requestHash: string; value: DirectoryImportResult }
  >();

  constructor(
    private readonly audit: AuditLogWriter,
    private readonly members: Pick<MemberRepository, "getById" | "getByEmail">,
    private readonly provedEmailOf: (memberId: string) => string | null,
    private readonly cleanup: InMemoryMediaCleanupRepository
  ) {
    cleanup.addBoundObjects((storageKey) =>
      [...this.photos.values()].some((photo) => photo.storageKey === storageKey)
    );
  }

  async list() {
    await this.followAccounts();
    return structuredClone([...this.households.values()]);
  }

  async accountsByProvedEmail(emails: string[]) {
    const accounts = new Map<string, DirectoryAccount>();
    for (const email of emails) {
      const member = await this.members.getByEmail(email);
      if (
        member &&
        (member.status === "active" || member.status === "pending") &&
        this.provedEmailOf(member.id) === member.email
      ) {
        accounts.set(email, accountOf(member));
      }
    }
    return accounts;
  }

  async save(
    householdId: string,
    content: DirectoryHouseholdContent,
    expectedRevision: number,
    audit: DirectoryAudit
  ) {
    await this.followAccounts();
    const before = this.households.get(householdId) ?? null;
    if ((before?.revision ?? 0) !== expectedRevision) return null;
    const after = savedHousehold(householdId, before, content);
    return after && this.change(before, after, audit);
  }

  async remove(
    householdId: string,
    expectedRevision: number,
    audit: DirectoryAudit
  ) {
    const before = this.households.get(householdId);
    if (!before || before.revision !== expectedRevision) return null;
    return this.change(before, null, audit);
  }

  async importHouseholds(
    request: ClientRequest,
    contents: DirectoryHouseholdContent[],
    audit: (result: DirectoryImportResult) => AuditLogInput
  ): Promise<ClientRequestResult<DirectoryImportResult>> {
    const earlier = this.imports.get(request.id);
    if (earlier) return { status: "earlier", ...earlier };
    const result = {
      householdCount: contents.length,
      personCount: contents.reduce((sum, item) => sum + item.people.length, 0)
    };
    const records = contents.map(
      (content) => savedHousehold(randomUUID(), null, content)!
    );
    return withDeferredAudit(
      this.audit,
      async (writer) => {
        this.imports.set(request.id, {
          requestHash: request.requestHash,
          value: result
        });
        for (const record of records) this.households.set(record.id, record);
        await writer.record(audit(result));
        return { status: "created" as const, value: result };
      },
      () => {
        this.imports.delete(request.id);
        for (const record of records) this.households.delete(record.id);
      }
    );
  }

  async findPhoto(photoId: string) {
    return this.photos.get(photoId) ?? null;
  }

  async savePhoto(
    photo: DirectoryPhotoRecord,
    cleanupTaskId: string,
    audit: DirectoryAudit
  ) {
    const before = this.households.get(photo.householdId);
    const after = before && withPhoto(before, photo, photo.id);
    if (!before || !after) return null;
    return this.change(before, after, audit, () => {
      const bound = this.cleanup.bind({
        id: cleanupTaskId,
        mediaAssetId: photo.id,
        storageKey: photo.storageKey
      });
      if (!bound) {
        throw new Error("The photo's cleanup task was not found in binding.");
      }
      this.photos.set(photo.id, photo);
    });
  }

  async removePhoto(owner: DirectoryPhotoOwner, audit: DirectoryAudit) {
    const before = this.households.get(owner.householdId);
    const after = before && withPhoto(before, owner, null);
    if (
      !before ||
      !after ||
      photoIdsOf(after).length === photoIdsOf(before).length
    ) {
      return [];
    }
    return this.change(before, after, audit);
  }

  async link(
    personId: string,
    memberId: string | null,
    audit: DirectoryAudit
  ): Promise<DirectoryLinkResult> {
    await this.followAccounts();
    const found = this.findPerson(({ id }) => id === personId);
    if (!found) return "person_missing";
    const { household, person } = found;
    if (memberId !== null && person.isChild) return "person_is_child";
    if ((person.account?.id ?? null) === memberId) return "saved";
    const member = memberId && (await this.members.getById(memberId));
    if (memberId !== null && !member) return "account_missing";
    if (memberId !== null && this.findPerson(isLinkedTo(memberId))) {
      return "account_taken";
    }
    const account = member ? accountOf(member) : null;
    await this.change(
      household,
      withPerson(household, { ...unlinkedPerson(person), account }),
      audit
    );
    return "saved";
  }

  async savePrivacy(
    memberId: string,
    choices: MyDirectoryPrivacyRequest,
    audit: DirectoryAudit
  ) {
    const found = this.findPerson(isLinkedTo(memberId));
    if (!found) return false;
    const { household, person } = found;
    const after = withPerson(household, {
      ...person,
      hidesPhone: choices.hidesPhone ?? person.hidesPhone,
      hidesEmail: choices.hidesEmail ?? person.hidesEmail
    });
    // Not a new revision: an editor's save keeps these choices.
    await this.change(
      household,
      { ...after, revision: household.revision },
      audit
    );
    return true;
  }

  /**
   * What Postgres does by itself: accounts show as they are now, and the
   * person of a deleted one stays without it, no longer shown.
   */
  private async followAccounts() {
    for (const household of this.households.values()) {
      for (const person of household.people) {
        if (!person.account) continue;
        const member = await this.members.getById(person.account.id);
        if (member) {
          person.account = accountOf(member);
        } else {
          this.households.set(
            household.id,
            withPerson(this.households.get(household.id)!, {
              ...unlinkedPerson(person),
              isShown: false
            })
          );
        }
      }
    }
  }

  private findPerson(matches: (person: DirectoryPersonRecord) => boolean) {
    for (const household of this.households.values()) {
      const person = household.people.find(matches);
      if (person) return { household, person };
    }
    return null;
  }

  private change(
    before: DirectoryHouseholdRecord | null,
    after: DirectoryHouseholdRecord | null,
    audit: DirectoryAudit,
    bind: () => void = () => undefined
  ): Promise<LeftPhoto[]> {
    const id = (after ?? before)!.id;
    const kept = new Set(photoIdsOf(after));
    const left = photoIdsOf(before)
      .filter((photoId) => !kept.has(photoId))
      .map((photoId) => this.photos.get(photoId)!);
    const touched = [...kept, ...left.map((photo) => photo.id)];
    const restores = [
      rememberEntries(this.households, (_, key) => key === id),
      rememberEntries(this.photos, (_, key) => touched.includes(key)),
      ...touched.map((photoId) => this.cleanup.rememberTasks(photoId))
    ];
    return withDeferredAudit(
      this.audit,
      async (writer) => {
        bind();
        if (after) this.households.set(id, after);
        else this.households.delete(id);
        for (const photo of left) {
          this.photos.delete(photo.id);
          this.cleanup.scheduleNow(
            {
              mediaAssetId: photo.id,
              storageKey: photo.storageKey,
              reason: "relocated_source"
            },
            new Date()
          );
        }
        await writer.record(audit(before, after));
        return left.map(({ id: photoId, storageKey }) => ({
          id: photoId,
          storageKey
        }));
      },
      () => restores.forEach((restore) => restore())
    );
  }
}

function isLinkedTo(memberId: string) {
  return (person: DirectoryPersonRecord) => person.account?.id === memberId;
}

function accountOf({ id, displayName, email }: DirectoryAccount) {
  return { id, displayName, email };
}
