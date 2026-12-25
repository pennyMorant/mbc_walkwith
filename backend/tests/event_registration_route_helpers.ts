import { randomUUID } from "node:crypto";
import {
  auditLogListResponseSchema,
  eventRegistrationListResponseSchema,
  lifePostSchema,
  publicLifePostSchema
} from "@mbc/api-contracts";
import { expect } from "vitest";

import { expectResponseData } from "./contract_assertions.js";
import type { buildTestApp } from "./route_test_harness.js";

export type TestApp = Awaited<ReturnType<typeof buildTestApp>>["app"];
export type InjectResponse = Awaited<ReturnType<typeof register>>;

export type IntentContext = {
  app: TestApp;
  postId: string;
  memberAccessToken: string;
  adminAccessToken: string;
};

export async function publishEvent(
  app: TestApp,
  accessToken: string,
  settings: {
    title: string;
    registrationCapacity: number;
    registrationMaxPartySize: number;
    registrationDeadline?: string;
    startsAt?: string;
  }
) {
  const createResponse = await app.inject({
    method: "POST",
    url: "/v1/admin/life-posts",
    headers: { authorization: `Bearer ${accessToken}` },
    payload: {
      clientRequestId: randomUUID(),
      type: "fellowship",
      body: "Registration stays idempotent.",
      iconName: "event",
      startsAt: "2030-08-01T18:00:00.000Z",
      visibility: "private",
      registrationEnabled: true,
      ...settings
    }
  });
  expect(createResponse.statusCode).toBe(200);
  const created = expectResponseData(
    createResponse,
    lifePostSchema,
    `${settings.title} create`
  );
  const publishResponse = await app.inject({
    method: "POST",
    url: `/v1/admin/life-posts/${created.id}/publish`,
    headers: {
      authorization: `Bearer ${accessToken}`,
      "x-life-post-revision": String(created.revision)
    },
    payload: { visibility: "members" }
  });
  expect(publishResponse.statusCode).toBe(200);
  return expectResponseData(
    publishResponse,
    lifePostSchema,
    `${settings.title} publish`
  );
}

export function register(
  app: TestApp,
  postId: string,
  memberAccessToken: string,
  partySize: number,
  { note }: { note?: string | undefined } = {}
) {
  return app.inject({
    method: "POST",
    url: `/v1/member/life/posts/${postId}/register`,
    headers: { authorization: `Bearer ${memberAccessToken}` },
    payload: note === undefined ? { partySize } : { partySize, note }
  });
}

export async function registerOne({
  app,
  postId,
  memberAccessToken
}: IntentContext) {
  const response = await register(app, postId, memberAccessToken, 1);
  expect(response.statusCode).toBe(200);
  return null;
}

export function scan(app: TestApp, memberAccessToken: string, code: string) {
  return app.inject({
    method: "POST",
    url: "/v1/member/life/check-in-code",
    headers: { authorization: `Bearer ${memberAccessToken}` },
    payload: { code }
  });
}

export async function registrationSummary({
  app,
  postId,
  memberAccessToken
}: IntentContext) {
  const response = await app.inject({
    method: "GET",
    url: `/v1/member/life/posts/${postId}`,
    headers: { authorization: `Bearer ${memberAccessToken}` }
  });
  return expectResponseData(response, publicLifePostSchema, "member event")
    .registrationSummary;
}

export async function registrationRows(
  app: TestApp,
  accessToken: string,
  postId: string
) {
  const response = await app.inject({
    method: "GET",
    url: `/v1/admin/life-posts/${postId}/registrations`,
    headers: { authorization: `Bearer ${accessToken}` }
  });
  return expectResponseData(
    response,
    eventRegistrationListResponseSchema,
    "event registrations"
  ).items;
}

// The audit rows of a member registration action, such as member_cancel.
export function auditRows(app: TestApp, accessToken: string, action: string) {
  return actionAuditRows(
    app,
    accessToken,
    `life_post.registration.${action}`,
    "event_registration"
  );
}

export async function actionAuditRows(
  app: TestApp,
  accessToken: string,
  action: string,
  resourceType: string
) {
  const response = await app.inject({
    method: "GET",
    url: `/v1/admin/audit-logs?action=${action}&resourceType=${resourceType}&limit=20`,
    headers: { authorization: `Bearer ${accessToken}` }
  });
  return expectResponseData(
    response,
    auditLogListResponseSchema,
    `${action} audit`
  ).items;
}
