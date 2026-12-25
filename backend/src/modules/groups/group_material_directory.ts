import type { GroupMaterialType } from "@mbc/api-contracts";

import { recordExists } from "../../shared/db/invalid_input.js";

export interface GroupMaterialDirectory {
  exists(type: GroupMaterialType, id: string): Promise<boolean>;
}

interface PlanLookup {
  getPlanById(id: string): Promise<unknown | null>;
}

interface GuideLookup {
  getGuideById(id: string): Promise<unknown | null>;
}

interface CourseLookup {
  getById(id: string): Promise<unknown | null>;
}

export class RepositoryGroupMaterialDirectory
  implements GroupMaterialDirectory
{
  constructor(
    private readonly readingPlans: PlanLookup,
    private readonly sermonGuides: GuideLookup,
    private readonly courses: CourseLookup
  ) {}

  async exists(type: GroupMaterialType, id: string) {
    switch (type) {
      case "manual":
        return true;
      case "reading_plan":
        return recordExists(this.readingPlans.getPlanById(id));
      case "sermon_discussion_guide":
        return recordExists(this.sermonGuides.getGuideById(id));
      case "course":
        return recordExists(this.courses.getById(id));
    }
  }
}
