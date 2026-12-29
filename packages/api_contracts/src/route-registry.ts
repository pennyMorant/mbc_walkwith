import { communityRouteContracts } from "./route_registry_community.js";
import { contentRouteContracts } from "./route_registry_content.js";
import { platformRouteContracts } from "./route_registry_platform.js";

export type ApiRouteContractSurface =
  | "public"
  | "member"
  | "admin"
  | "provider"
  | "diagnostic";

export type ApiRouteContractEntry = {
  featureId: string;
  surface: ApiRouteContractSurface;
  owner: string;
  contractFile: string | null;
  sdkDocs: readonly string[];
  backendRouteFiles: readonly string[];
  clientFiles: readonly string[];
  routes: readonly string[];
  notes?: string;
};

/**
 * Every backend route with its contract, SDK docs, route files and clients,
 * grouped by area; `check:contracts` checks it against the route files.
 */
export const apiRouteContractRegistry = [
  ...platformRouteContracts,
  ...contentRouteContracts,
  ...communityRouteContracts
] as const satisfies readonly ApiRouteContractEntry[];
