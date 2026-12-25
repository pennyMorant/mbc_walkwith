import type {
  DiscipleshipAssignmentCreateRequest,
  DiscipleshipTaskReferenceType
} from "@mbc/api-contracts";

import { recordExists } from "../../shared/db/invalid_input.js";

export interface DiscipleshipReferenceDirectory {
  exists(type: DiscipleshipTaskReferenceType, id: string): Promise<boolean>;
}

/** Who an assignment is for: a member, or a newcomer's profile. */
export type DiscipleshipAssignmentSource = Pick<
  DiscipleshipAssignmentCreateRequest,
  "sourceType" | "sourceId" | "userId"
>;

export interface DiscipleshipSourceDirectory {
  exists(input: DiscipleshipAssignmentSource): Promise<boolean>;
}

/** The admin accounts an assignment may be given to. */
export interface DiscipleshipAssigneeDirectory {
  userExists(adminUserId: string): Promise<boolean>;
}

interface IdLookup {
  getById(id: string): Promise<unknown | null>;
}

interface PlanLookup {
  getPlanById(id: string): Promise<unknown | null>;
}

interface GuideLookup {
  getGuideById(id: string): Promise<unknown | null>;
}

interface AssignmentLookup {
  getAssignmentById(id: string): Promise<unknown | null>;
}

interface RegistrationLookup {
  getRegistrationById(
    lifePostId: string,
    registrationId: string
  ): Promise<unknown | null>;
}

interface GroupApplicationLookup {
  getApplicationById(
    groupId: string,
    applicationId: string
  ): Promise<unknown | null>;
}

export class RepositoryDiscipleshipReferenceDirectory
  implements DiscipleshipReferenceDirectory
{
  constructor(
    private readonly readingPlans: PlanLookup,
    private readonly sermons: IdLookup,
    private readonly sermonGuides: GuideLookup,
    private readonly courses: IdLookup,
    private readonly groups: GroupApplicationLookup,
    private readonly serving: AssignmentLookup,
    private readonly registrations: RegistrationLookup,
    private readonly care: IdLookup
  ) {}

  async exists(type: DiscipleshipTaskReferenceType, id: string) {
    switch (type) {
      case "manual_review":
        return true;
      case "reading_plan":
        return recordExists(this.readingPlans.getPlanById(id));
      case "sermon":
        return recordExists(this.sermons.getById(id));
      case "sermon_discussion_guide":
        return recordExists(this.sermonGuides.getGuideById(id));
      case "course":
        return recordExists(this.courses.getById(id));
      case "group_application": {
        const parts = id.split(":");
        return (
          parts.length === 2 &&
          parts.every(Boolean) &&
          (await recordExists(this.groups.getApplicationById(parts[0]!, parts[1]!)))
        );
      }
      case "serving_assignment":
        return recordExists(this.serving.getAssignmentById(id));
      case "event_registration":
        return compositeReferenceExists(id, (lifePostId, registrationId) =>
          this.registrations.getRegistrationById(lifePostId, registrationId)
        );
      case "care_request":
        return recordExists(this.care.getById(id));
    }
  }
}

async function compositeReferenceExists(
  id: string,
  lookup: (ownerId: string, resourceId: string) => Promise<unknown | null>
) {
  const parts = id.split(":");
  return (
    parts.length === 2 &&
    parts.every(Boolean) &&
    (await recordExists(lookup(parts[0]!, parts[1]!)))
  );
}

export class RepositoryDiscipleshipSourceDirectory
  implements DiscipleshipSourceDirectory
{
  constructor(
    private readonly members: IdLookup,
    private readonly newcomers: IdLookup
  ) {}

  async exists(input: DiscipleshipAssignmentSource) {
    if (input.sourceType === "member") {
      return (
        !input.sourceId && (await recordExists(this.members.getById(input.userId)))
      );
    }
    return Boolean(
      input.sourceId && (await recordExists(this.newcomers.getById(input.sourceId)))
    );
  }
}
