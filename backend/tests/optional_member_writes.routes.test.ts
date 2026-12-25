import { randomUUID } from "node:crypto";
import {
  bibleVerseNoteListResponseSchema,
  bibleVerseNoteSchema,
  memberAuthLoginResponseSchema,
  prayerRequestSchema,
  readingPlanAssignmentListResponseSchema,
  readingPlanAssignmentSchema,
  readingPlanDayProgressSchema,
  readingPlanDaySchema,
  readingPlanSchema,
  sermonDiscussionGuideSchema,
  sermonDiscussionResponseSchema,
  sermonProgressSchema
} from "@mbc/api-contracts";
import type { LightMyRequestResponse } from "fastify";
import { describe, expect, it, vi } from "vitest";

import { InMemoryMemberAuthRepository } from "../src/modules/members/auth/in-memory-member-auth.repository.js";
import { expectResponseData } from "./contract_assertions.js";
import { buildTestApp, login, loginMember } from "./route_test_harness.js";

type TestApp = Awaited<ReturnType<typeof buildTestApp>>["app"];

const memberPassword = "MemberPass123!";

describe("optional member routes with a rejected member token", () => {
  it("rejects reading plan writes instead of running them as the guest", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    try {
      const { plan, dayId } = await publishOneDayPlan(app);
      const externalId = "ext_optional_auth_reader";
      const email = "optional-auth-reader@example.com";
      const member = await loginMember(app, {
        email,
        displayName: "Optional Auth Reader"
      });

      const assignResponse = await app.inject({
        method: "POST",
        url: `/v1/reading-plans/${plan.id}/assignments`,
        headers: identity(member.accessToken, externalId)
      });
      expect(assignResponse.statusCode).toBe(200);
      const assignment = expectResponseData(
        assignResponse,
        readingPlanAssignmentSchema,
        "member reading plan assignment"
      );
      expect(assignment).toMatchObject({
        userType: "member",
        userId: member.memberId
      });

      await signOut(app, member.accessToken);

      const checkInResponse = await app.inject({
        method: "PATCH",
        url: `/v1/reading-plans/assignments/${assignment.id}/days/${dayId}`,
        headers: identity(member.accessToken, externalId),
        payload: { status: "completed" }
      });
      expectSessionRejected(checkInResponse);

      const reassignResponse = await app.inject({
        method: "POST",
        url: `/v1/reading-plans/${plan.id}/assignments`,
        headers: identity(member.accessToken, externalId)
      });
      expectSessionRejected(reassignResponse);

      const statusResponse = await app.inject({
        method: "PATCH",
        url: `/v1/reading-plans/assignments/${assignment.id}/status`,
        headers: identity(member.accessToken, externalId),
        payload: { status: "paused" }
      });
      expectSessionRejected(statusResponse);

      const guestReadResponse = await app.inject({
        method: "GET",
        url: "/v1/me/reading-plans",
        headers: identity(member.accessToken, externalId)
      });
      expect(guestReadResponse.statusCode).toBe(200);
      const guestAssignments = expectResponseData(
        guestReadResponse,
        readingPlanAssignmentListResponseSchema,
        "guest reading plans read with a rejected token"
      );
      expect(guestAssignments.items).toEqual([]);

      const guestAssignResponse = await app.inject({
        method: "POST",
        url: `/v1/reading-plans/${plan.id}/assignments`,
        headers: identity(null, externalId)
      });
      expect(guestAssignResponse.statusCode).toBe(200);
      const guestAssignment = expectResponseData(
        guestAssignResponse,
        readingPlanAssignmentSchema,
        "guest reading plan assignment"
      );
      expect(guestAssignment).toMatchObject({
        userType: "external",
        userId: externalId
      });
      const guestCheckInResponse = await app.inject({
        method: "PATCH",
        url: `/v1/reading-plans/assignments/${guestAssignment.id}/days/${dayId}`,
        headers: identity(null, externalId),
        payload: { status: "completed" }
      });
      expect(guestCheckInResponse.statusCode).toBe(200);
      expect(
        expectResponseData(
          guestCheckInResponse,
          readingPlanDayProgressSchema,
          "guest reading plan check-in"
        )
      ).toMatchObject({ assignmentId: guestAssignment.id, status: "completed" });

      const freshToken = await signIn(app, email);
      const retriedCheckInResponse = await app.inject({
        method: "PATCH",
        url: `/v1/reading-plans/assignments/${assignment.id}/days/${dayId}`,
        headers: identity(freshToken, externalId),
        payload: { status: "completed" }
      });
      expect(retriedCheckInResponse.statusCode).toBe(200);
      expect(
        expectResponseData(
          retriedCheckInResponse,
          readingPlanDayProgressSchema,
          "member reading plan check-in after signing in again"
        )
      ).toMatchObject({ assignmentId: assignment.id, status: "completed" });
    } finally {
      await harness.close();
    }
  });

  it("rejects verse note writes instead of running them as the guest", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    try {
      const externalId = "ext_optional_auth_note_reader";
      const member = await loginMember(app, {
        email: "optional-auth-notes@example.com",
        displayName: "Optional Auth Notes"
      });
      const memberNoteResponse = await app.inject({
        method: "POST",
        url: "/v1/bible/verse-notes",
        headers: identity(member.accessToken, externalId),
        payload: notePayload("Written while signed in.")
      });
      expect(memberNoteResponse.statusCode).toBe(200);
      const memberNote = expectResponseData(
        memberNoteResponse,
        bibleVerseNoteSchema,
        "member verse note"
      );
      expect(memberNote.authorType).toBe("member");

      await signOut(app, member.accessToken);

      expectSessionRejected(
        await app.inject({
          method: "POST",
          url: "/v1/bible/verse-notes",
          headers: identity(member.accessToken, externalId),
          payload: notePayload("Written after the session expired.")
        })
      );
      expectSessionRejected(
        await app.inject({
          method: "PATCH",
          url: `/v1/bible/verse-notes/${memberNote.id}`,
          headers: identity(member.accessToken, externalId),
          payload: { content: "Edited after the session expired." }
        })
      );
      expectSessionRejected(
        await app.inject({
          method: "DELETE",
          url: `/v1/bible/verse-notes/${memberNote.id}`,
          headers: identity(member.accessToken, externalId)
        })
      );
      expectSessionRejected(
        await app.inject({
          method: "POST",
          url: "/v1/bible/verse-notes",
          headers: identity("not-a-member-token", externalId),
          payload: notePayload("Written with a malformed token.")
        }),
        "jwt_verify_failed"
      );

      const guestNoteResponse = await app.inject({
        method: "POST",
        url: "/v1/bible/verse-notes",
        headers: identity(null, externalId),
        payload: notePayload("Written as a guest.")
      });
      expect(guestNoteResponse.statusCode).toBe(200);
      expect(
        expectResponseData(
          guestNoteResponse,
          bibleVerseNoteSchema,
          "guest verse note"
        )
      ).toMatchObject({ authorType: "external", isMine: true });

      const listResponse = await app.inject({
        method: "GET",
        url: "/v1/bible/verse-notes?verseId=rom.8.28",
        headers: identity(member.accessToken, externalId)
      });
      expect(listResponse.statusCode).toBe(200);
      const notes = expectResponseData(
        listResponse,
        bibleVerseNoteListResponseSchema,
        "verse notes read with a rejected token"
      );
      expect(
        notes.items.map((note) => [note.content, note.authorType, note.isMine])
      ).toEqual(
        expect.arrayContaining([
          ["Written while signed in.", "member", false],
          ["Written as a guest.", "external", true]
        ])
      );
      expect(notes.items).toHaveLength(2);
    } finally {
      await harness.close();
    }
  });

  it("rejects sermon progress and prayer writes but keeps guest writes", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    try {
      const sermonId = "sermon-romans-hope";
      const externalId = "ext_optional_auth_listener";
      const member = await loginMember(app, {
        email: "optional-auth-listener@example.com",
        displayName: "Optional Auth Listener"
      });
      await signOut(app, member.accessToken);

      expectSessionRejected(
        await app.inject({
          method: "POST",
          url: `/v1/sermons/${sermonId}/progress`,
          headers: identity(member.accessToken, externalId),
          payload: { positionSeconds: 120, completed: false }
        })
      );
      const guestReadResponse = await app.inject({
        method: "GET",
        url: `/v1/sermons/${sermonId}/progress`,
        headers: identity(member.accessToken, externalId)
      });
      expect(guestReadResponse.statusCode).toBe(200);
      expect(guestReadResponse.json().data).toBeNull();

      const guestSaveResponse = await app.inject({
        method: "POST",
        url: `/v1/sermons/${sermonId}/progress`,
        headers: identity(null, externalId),
        payload: { positionSeconds: 240, completed: false }
      });
      expect(guestSaveResponse.statusCode).toBe(200);
      expect(
        expectResponseData(
          guestSaveResponse,
          sermonProgressSchema,
          "guest sermon progress"
        ).positionSeconds
      ).toBe(240);

      const prayer = {
        clientRequestId: randomUUID(),
        title: "Optional auth prayer",
        body: "Please pray for our family this week.",
        visibility: "members",
        submitterName: "Listener"
      };
      expectSessionRejected(
        await app.inject({
          method: "POST",
          url: "/v1/prayer-requests",
          headers: identity(member.accessToken, null),
          payload: prayer
        })
      );
      const guestPrayerResponse = await app.inject({
        method: "POST",
        url: "/v1/prayer-requests",
        payload: prayer
      });
      expect(guestPrayerResponse.statusCode).toBe(200);
      expectResponseData(
        guestPrayerResponse,
        prayerRequestSchema,
        "guest prayer request"
      );
    } finally {
      await harness.close();
    }
  });

  it("rejects sermon discussion responses but keeps guest and member writes", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    try {
      const guideId = await publishDiscussionGuide(app);
      const url = `/v1/sermon-discussion-guides/${guideId}/responses`;
      const externalId = "ext_optional_auth_discussion";
      const email = "optional-auth-discussion@example.com";
      const member = await loginMember(app, {
        email,
        displayName: "Optional Auth Discussion"
      });
      const answer = (content: string) => ({
        clientRequestId: randomUUID(),
        questionId: "q1",
        content,
        status: "private"
      });
      await signOut(app, member.accessToken);

      expectSessionRejected(
        await app.inject({
          method: "POST",
          url,
          headers: identity(member.accessToken, externalId),
          payload: answer("Written after the session expired.")
        })
      );

      const guestResponse = await app.inject({
        method: "POST",
        url,
        headers: identity(null, externalId),
        payload: answer("Written as a guest.")
      });
      expect(guestResponse.statusCode).toBe(200);
      expect(
        expectResponseData(
          guestResponse,
          sermonDiscussionResponseSchema,
          "guest discussion response"
        )
      ).toMatchObject({ userType: "external", userId: externalId });

      const memberResponse = await app.inject({
        method: "POST",
        url,
        headers: identity(await signIn(app, email), externalId),
        payload: answer("Written after signing in again.")
      });
      expect(memberResponse.statusCode).toBe(200);
      expect(
        expectResponseData(
          memberResponse,
          sermonDiscussionResponseSchema,
          "member discussion response"
        )
      ).toMatchObject({ userType: "member", userId: member.memberId });
    } finally {
      await harness.close();
    }
  });
});

describe("optional member routes with a token that is not a token", () => {
  it("serve a read as the guest instead of failing", async () => {
    const harness = await buildTestApp();
    try {
      const part = (value: string) => Buffer.from(value).toString("base64url");
      const nonJsonPayload = [
        part('{"alg":"HS256","typ":"JWT"}'),
        part("x"),
        part("sig")
      ].join(".");
      for (const token of ["not-a-jwt", nonJsonPayload]) {
        const response = await harness.app.inject({
          method: "GET",
          url: "/v1/groups",
          headers: identity(token, null)
        });
        expect(response.statusCode).toBe(200);
      }
    } finally {
      await harness.close();
    }
  });
});

describe("optional member routes when the session store fails", () => {
  it("answers a retryable 500, not a 401 that signs the member out", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const sessionStore = vi
      .spyOn(InMemoryMemberAuthRepository.prototype, "isSessionActive")
      .mockRejectedValue(new Error("connection terminated unexpectedly"));
    try {
      const member = await loginMember(app, {
        email: "optional-auth-outage@example.com",
        displayName: "Optional Auth Outage"
      });
      const responses = [
        await app.inject({
          method: "POST",
          url: "/v1/prayer-requests",
          headers: identity(member.accessToken, null),
          payload: {
            clientRequestId: randomUUID(),
            title: "Outage prayer",
            body: "Please pray for our family this week.",
            visibility: "members",
            submitterName: "Listener"
          }
        }),
        await app.inject({
          method: "GET",
          url: "/v1/member/auth/me",
          headers: identity(member.accessToken, null)
        })
      ];

      expect(sessionStore).toHaveBeenCalled();
      for (const response of responses) {
        expect(response.statusCode).toBe(500);
        expect(response.json().error).toMatchObject({
          code: "internal_error",
          category: "internal_error",
          message: "Internal server error.",
          retryable: true
        });
      }
    } finally {
      sessionStore.mockRestore();
      await harness.close();
    }
  });
});

function identity(accessToken: string | null, externalId: string | null) {
  return {
    ...(accessToken ? { authorization: `Bearer ${accessToken}` } : {}),
    ...(externalId ? { "x-external-user-id": externalId } : {})
  };
}

function expectSessionRejected(
  response: LightMyRequestResponse,
  reason = "revoked"
) {
  expect(response.statusCode).toBe(401);
  expect(response.json().error).toMatchObject({
    code: "member_session_invalid",
    category: "authentication_required",
    sourceLayer: "feature",
    recoverable: true,
    retryable: false,
    nextAction: "sign_in",
    evidence: { reason }
  });
}

async function signOut(app: TestApp, accessToken: string) {
  const response = await app.inject({
    method: "POST",
    url: "/v1/member/auth/logout",
    headers: { authorization: `Bearer ${accessToken}` }
  });
  expect(response.statusCode).toBe(200);
}

async function signIn(app: TestApp, email: string) {
  const response = await app.inject({
    method: "POST",
    url: "/v1/member/auth/login",
    payload: { email, password: memberPassword }
  });
  expect(response.statusCode).toBe(200);
  return expectResponseData(
    response,
    memberAuthLoginResponseSchema,
    "member sign-in again"
  ).accessToken;
}

function notePayload(content: string) {
  return {
    clientRequestId: randomUUID(),
    verseId: "rom.8.28",
    bookId: "rom",
    chapter: 8,
    verse: 28,
    content
  };
}

async function publishDiscussionGuide(app: TestApp) {
  const { accessToken } = await login(app);
  const admin = { authorization: `Bearer ${accessToken}` };
  const draftResponse = await app.inject({
    method: "POST",
    url: "/v1/admin/sermon-discussion-guides",
    headers: admin,
    payload: {
      clientRequestId: randomUUID(),
      sermonId: "sermon-romans-hope",
      title: "Optional Auth Discussion",
      status: "review",
      audienceType: "public",
      questions: [
        { id: "q1", type: "application", prompt: "What will you do?", sort: 10 }
      ]
    }
  });
  expect(draftResponse.statusCode).toBe(200);
  const draft = expectResponseData(
    draftResponse,
    sermonDiscussionGuideSchema,
    "optional auth discussion guide draft"
  );
  const publishResponse = await app.inject({
    method: "PATCH",
    url: `/v1/admin/sermon-discussion-guides/${draft.id}`,
    headers: admin,
    payload: { status: "published", expectedRevision: draft.revision }
  });
  expect(publishResponse.statusCode).toBe(200);
  return draft.id;
}

async function publishOneDayPlan(app: TestApp) {
  const { accessToken } = await login(app);
  const admin = { authorization: `Bearer ${accessToken}` };
  const draftResponse = await app.inject({
    method: "POST",
    url: "/v1/admin/reading-plans",
    headers: admin,
    payload: {
      clientRequestId: randomUUID(),
      title: "Optional Auth Plan",
      status: "draft",
      visibility: "public",
      locale: "en",
      durationDays: 1
    }
  });
  expect(draftResponse.statusCode).toBe(200);
  const draft = expectResponseData(
    draftResponse,
    readingPlanSchema,
    "optional auth plan draft"
  );
  const dayResponse = await app.inject({
    method: "POST",
    url: `/v1/admin/reading-plans/${draft.id}/days`,
    headers: admin,
    payload: {
      dayNumber: 1,
      references: [{ bookId: "john", chapter: 1, startVerse: 1, endVerse: 5 }]
    }
  });
  expect(dayResponse.statusCode).toBe(200);
  const day = expectResponseData(
    dayResponse,
    readingPlanDaySchema,
    "optional auth plan day"
  );
  const publishResponse = await app.inject({
    method: "PATCH",
    url: `/v1/admin/reading-plans/${draft.id}`,
    headers: admin,
    payload: { status: "published" }
  });
  expect(publishResponse.statusCode).toBe(200);
  return {
    plan: expectResponseData(
      publishResponse,
      readingPlanSchema,
      "optional auth plan publish"
    ),
    dayId: day.id
  };
}
