import type {
  DirectoryHousehold,
  DirectoryHouseholdSaveRequest,
  DirectoryImportPreview,
  DirectoryImportRequest,
  DirectoryImportResult,
  DirectoryOverview,
  MemberDirectoryHousehold,
  MemberDirectoryHouseholdDetail,
  MyDirectoryEntryResponse,
  MyDirectoryPrivacyRequest
} from "@mbc/api-contracts";

import {
  FixedWindowRateLimiter,
  type RateLimitDecision
} from "../../shared/http/rate-limiter.js";
import {
  clientRequest,
  settleClientRequest
} from "../../shared/idempotency/client_request.js";
import type { RateLimitStore } from "../../shared/http/rate_limit_store.js";
import type { FeatureSwitches } from "../settings/feature_switches.js";
import { directoryAudit, directoryImportAudit } from "./church_directory_audit.js";
import {
  directoryAccountTaken,
  directoryEntryNotFound,
  directoryImportInvalid,
  directoryImportRepeated,
  directoryStateChanged
} from "./church_directory_errors.js";
import type {
  ChurchDirectoryRepository,
  DirectoryHouseholdRecord,
  DirectoryPersonRecord,
  DirectoryPhotoOwner
} from "./church_directory.repository.js";
import { compareHouseholds, isHouseholdShown } from "./directory_household.js";
import { importedContent, readDirectoryImport } from "./directory_import.js";
import type { DirectoryPhotoService } from "./directory_photo.service.js";

/** Households with contact details a member may open in an hour. */
const viewsPerHour = 60;

/**
 * The church's own directory: real people, kept by co-workers, apart from
 * the accounts members sign up for. Members read who is shown in it.
 */
export class ChurchDirectoryService {
  private readonly viewLimiter: FixedWindowRateLimiter;

  constructor(
    private readonly repository: ChurchDirectoryRepository,
    private readonly photos: DirectoryPhotoService,
    private readonly switches: FeatureSwitches,
    rateLimitStore: RateLimitStore
  ) {
    this.viewLimiter = new FixedWindowRateLimiter({
      namespace: "church_directory:view",
      windowMs: 60 * 60_000,
      limit: viewsPerHour,
      store: rateLimitStore
    });
  }

  async overview(): Promise<DirectoryOverview> {
    const households = await this.sorted();
    const people = households.flatMap((household) => household.people);
    const linked = new Set(people.flatMap(({ account }) => account?.id ?? []));
    const withoutAccount = people.filter(
      (person) => person.email && !person.account
    );
    const accounts = await this.repository.accountsByProvedEmail([
      ...new Set(withoutAccount.map((person) => person.email.toLowerCase()))
    ]);
    const suggested = (person: DirectoryPersonRecord) => {
      if (!person.email || person.account) return null;
      const account = accounts.get(person.email.toLowerCase());
      return account && !linked.has(account.id) ? account : null;
    };
    return {
      households: households.map((household) => ({
        ...household,
        people: household.people.map((person) => ({
          ...person,
          suggestedAccount: suggested(person)
        }))
      }))
    };
  }

  async save(
    householdId: string,
    { expectedRevision, household }: DirectoryHouseholdSaveRequest,
    actorUserId: string | null
  ): Promise<DirectoryHousehold> {
    const left = await this.repository.save(
      householdId,
      household,
      expectedRevision,
      directoryAudit("save", actorUserId)
    );
    if (!left) throw directoryStateChanged(householdId);
    await this.photos.deleteLeft(left);
    return this.household(householdId);
  }

  async remove(
    householdId: string,
    expectedRevision: number,
    actorUserId: string | null
  ): Promise<{ deleted: true }> {
    const left = await this.repository.remove(
      householdId,
      expectedRevision,
      directoryAudit("delete", actorUserId)
    );
    if (!left) throw directoryStateChanged(householdId);
    await this.photos.deleteLeft(left);
    return { deleted: true };
  }

  async savePhoto(
    owner: DirectoryPhotoOwner,
    image: { mimeType: string; buffer: Buffer },
    actorUserId: string | null
  ): Promise<DirectoryHousehold> {
    await this.photos.save(owner, image, directoryAudit("photo", actorUserId));
    return this.household(owner.householdId);
  }

  async removePhoto(
    owner: DirectoryPhotoOwner,
    actorUserId: string | null
  ): Promise<DirectoryHousehold> {
    await this.photos.deleteLeft(
      await this.repository.removePhoto(
        owner,
        directoryAudit("photo", actorUserId)
      )
    );
    return this.household(owner.householdId);
  }

  readPhoto(photoId: string) {
    return this.photos.read(photoId);
  }

  async link(
    personId: string,
    memberId: string | null,
    actorUserId: string | null
  ): Promise<DirectoryHousehold> {
    const result = await this.repository.link(
      personId,
      memberId,
      directoryAudit("link", actorUserId)
    );
    if (result === "account_taken") throw directoryAccountTaken();
    if (result !== "saved") throw directoryEntryNotFound();
    const { households } = await this.overview();
    const household = households.find(({ people }) =>
      people.some(({ id }) => id === personId)
    );
    if (!household) throw directoryEntryNotFound();
    return household;
  }

  async previewImport(csv: string): Promise<DirectoryImportPreview> {
    return readDirectoryImport(csv, await this.sorted());
  }

  /** Reads the file again: what is added is what the backend checked. */
  async importHouseholds(
    { csv, importId, skipLines }: DirectoryImportRequest,
    actorUserId: string | null
  ): Promise<DirectoryImportResult> {
    const { households, problems } = await this.previewImport(csv);
    if (problems.length > 0) throw directoryImportInvalid(problems.length);
    const skipped = new Set(skipLines);
    const contents = households
      .filter(({ line }) => !skipped.has(line))
      .map(importedContent);
    const request = clientRequest(importId, contents);
    return settleClientRequest(
      await this.repository.importHouseholds(request, contents, (result) =>
        directoryImportAudit(importId, actorUserId, result)
      ),
      request,
      directoryImportRepeated
    );
  }

  /** Who a member can look for, without the ways to reach them. */
  async forMembers(): Promise<{ households: MemberDirectoryHousehold[] }> {
    await this.switches.assertEnabled("directory");
    // Sorted by who is shown: the order must not tell who is not.
    return {
      households: (await this.repository.list())
        .filter(isHouseholdShown)
        .map(shownHousehold)
        .sort(compareHouseholds)
    };
  }

  /** Counts a member's look at contact details, against copying them all. */
  countView(memberId: string): Promise<RateLimitDecision> {
    return this.viewLimiter.check(memberId);
  }

  /** One household with phones and emails. */
  async openForMember(
    householdId: string
  ): Promise<MemberDirectoryHouseholdDetail> {
    await this.switches.assertEnabled("directory");
    const household = (await this.repository.list()).find(
      ({ id }) => id === householdId
    );
    if (!household || !isHouseholdShown(household)) {
      throw directoryEntryNotFound();
    }
    return {
      ...shownHousehold(household),
      people: shownPeople(household).map((person) => ({
        ...shownPerson(person),
        phone: reachable(person.phone, person.showsPhone, person.hidesPhone),
        email: reachable(person.email, person.showsEmail, person.hidesEmail)
      }))
    };
  }

  /** Only a photo a member can come across in the directory. */
  async readPhotoForMember(photoId: string) {
    const { households } = await this.forMembers();
    const isShown = households.some(
      (household) =>
        household.photoId === photoId ||
        household.people.some((person) => person.photoId === photoId)
    );
    if (!isShown) throw directoryEntryNotFound();
    return this.photos.read(photoId);
  }

  async ownEntry(memberId: string): Promise<MyDirectoryEntryResponse> {
    const person = (await this.repository.list())
      .flatMap((household) => household.people)
      .find(({ account }) => account?.id === memberId);
    if (!person) return { entry: null };
    const { nameZh, nameEn, isShown, phone, email, hidesPhone, hidesEmail } =
      person;
    return {
      entry: { nameZh, nameEn, isShown, phone, email, hidesPhone, hidesEmail }
    };
  }

  async saveOwnPrivacy(
    memberId: string,
    choices: MyDirectoryPrivacyRequest
  ): Promise<MyDirectoryEntryResponse> {
    const saved = await this.repository.savePrivacy(
      memberId,
      choices,
      directoryAudit("privacy", memberId)
    );
    if (!saved) throw directoryEntryNotFound();
    return this.ownEntry(memberId);
  }

  private async sorted() {
    return (await this.repository.list()).sort(compareHouseholds);
  }

  private async household(householdId: string) {
    const { households } = await this.overview();
    const household = households.find(({ id }) => id === householdId);
    if (!household) throw directoryStateChanged(householdId);
    return household;
  }
}

function shownPeople(household: DirectoryHouseholdRecord) {
  return household.people.filter((person) => person.isShown);
}

function shownHousehold(
  household: DirectoryHouseholdRecord
): MemberDirectoryHousehold {
  return {
    id: household.id,
    city: household.city,
    photoId: household.photoId,
    people: shownPeople(household).map(shownPerson)
  };
}

function shownPerson({
  id,
  nameZh,
  nameEn,
  isChild,
  photoId
}: DirectoryPersonRecord) {
  return { id, nameZh, nameEn, isChild, photoId };
}

function reachable(value: string, isShown: boolean, isHidden: boolean) {
  return value && isShown && !isHidden ? value : null;
}
