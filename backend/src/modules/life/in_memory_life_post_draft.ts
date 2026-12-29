import type { LifePost, LifePostUpsertRequest } from "@mbc/api-contracts";
import { randomUUID } from "node:crypto";

import { lifePostRegistrationSummary } from "./life_post_registration_summary.js";

/** A post as creating it stores it in memory. */
export function newInMemoryLifePost(input: LifePostUpsertRequest): LifePost {
  const now = new Date().toISOString();
  return {
    id: randomUUID(),
    revision: 0,
    sourceLocale: input.sourceLocale,
    type: input.type,
    title: input.title,
    body: input.body,
    meta: input.meta,
    location: input.location,
    iconName: input.iconName,
    startsAt: input.startsAt ?? null,
    endsAt: input.endsAt ?? null,
    visibility: input.visibility,
    imageMediaId: input.imageMediaId ?? null,
    imageUrl: null,
    sort: input.sort,
    ctaLabel: cleanNullableString(input.ctaLabel),
    ctaUrl: cleanNullableString(input.ctaUrl),
    registrationEnabled: input.registrationEnabled,
    registrationCapacity: input.registrationCapacity ?? null,
    registrationDeadline: input.registrationDeadline ?? null,
    registrationAllowCancellation: input.registrationAllowCancellation,
    registrationMaxPartySize: input.registrationMaxPartySize,
    registrationSummary: lifePostRegistrationSummary(input),
    status: input.status,
    updatedAt: now
  };
}

export function cleanNullableString(
  value: string | null | undefined
): string | null {
  const clean = value?.trim();
  return clean ? clean : null;
}
