import { describe, expect, test } from "bun:test";

import {
  createMemberEditorForm,
  isValidOptionalYear,
  loadMemberEditorForm,
  memberCreatePayloadFromForm,
  memberFilterSnapshot,
  memberPayloadFromForm,
  resetMemberEditorForm,
  sameMemberFilters
} from "../src/features/members/member_workspace_models";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe("member workspace models", () => {
  test("snapshots trimmed filters only when the page applies them", () => {
    expect(
      memberFilterSnapshot({
        query: "  grace  ",
        status: "active",
        fellowshipGroupId: "  group-1 "
      })
    ).toEqual({
      query: "grace",
      status: "active",
      fellowshipGroupId: "group-1",
      limit: 50
    });
  });

  test("builds a normalized member intent without sharing role state", () => {
    const form = createMemberEditorForm();
    form.email = " member@example.com ";
    form.displayName = " Grace Member ";
    form.phone = "   ";
    form.address = "  Example Campus ";
    form.faithStartYear = " 2004 ";
    form.baptizedYear = "2005";
    form.joinedChurchAt = "2020-01-05";
    form.emergencyContactName = " Grace Contact ";
    form.emergencyContactPhone = " 555-0100 ";
    form.fellowshipGroupId = " group-1 ";
    const payload = memberPayloadFromForm(form);

    expect(payload.email).toBe("member@example.com");
    expect(payload.displayName).toBe("Grace Member");
    expect(payload.phone).toBeNull();
    expect(payload.address).toBe("Example Campus");
    expect(payload.faithStartYear).toBe(2004);
    expect(payload.baptizedYear).toBe(2005);
    expect(payload.joinedChurchAt).toBe("2020-01-05");
    expect(payload.emergencyContactName).toBe("Grace Contact");
    expect(payload.emergencyContactPhone).toBe("555-0100");
    expect(payload.fellowshipGroupId).toBe("group-1");
    expect(payload.roles).not.toBe(form.roles);
  });

  test("resets the existing reactive form identity", () => {
    const form = createMemberEditorForm();
    const identity = form;
    form.email = "changed@example.com";
    form.roles = ["pastor"];

    resetMemberEditorForm(form);

    expect(form).toBe(identity);
    expect(form.email).toBe("");
    expect(form.roles).toEqual(["member"]);
  });

  test("loads every admin-editable profile field from member detail", () => {
    const form = createMemberEditorForm();
    loadMemberEditorForm(form, {
      id: "member-1",
      email: "member@example.com",
      displayName: "Member",
      phone: "555-0101",
      address: "Example Campus",
      faithStartYear: 2004,
      baptizedYear: 2005,
      joinedChurchAt: "2020-01-05",
      emergencyContactName: "Grace Contact",
      emergencyContactPhone: "555-0100",
      status: "active",
      roles: ["member"],
      appLocale: "en",
      fellowshipGroupId: null,
      notificationSettings: {
        weeklyBulletin: true,
        sermonPublished: true,
        lifePostPublished: true,
        prayerUpdates: false
      },
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z"
    });

    expect(form.address).toBe("Example Campus");
    expect(form.faithStartYear).toBe("2004");
    expect(form.baptizedYear).toBe("2005");
    expect(form.joinedChurchAt).toBe("2020-01-05");
    expect(form.emergencyContactName).toBe("Grace Contact");
    expect(form.emergencyContactPhone).toBe("555-0100");
  });

  test("keeps one create submission id through retries and makes a new one for the next submission", () => {
    const form = createMemberEditorForm();
    form.email = "new.member@example.com";
    form.displayName = "New Member";

    // Saving again after a failure or a lost answer sends the same id, even
    // if the admin corrected the form meanwhile: the backend then refuses
    // instead of adding a second member.
    const sent = memberCreatePayloadFromForm(form);
    form.displayName = "New Member Corrected";
    const retried = memberCreatePayloadFromForm(form);
    expect(sent.clientRequestId).toMatch(uuid);
    expect(retried.clientRequestId).toBe(sent.clientRequestId);
    expect(retried.displayName).toBe("New Member Corrected");
    // An update sends no submission id.
    expect(memberPayloadFromForm(form)).not.toHaveProperty("clientRequestId");

    // The create that succeeded loads its member into the form.
    loadMemberEditorForm(form, {
      ...memberProfile(),
      email: "new.member@example.com"
    });
    const afterSuccess = form.clientRequestId;
    expect(afterSuccess).toMatch(uuid);
    expect(afterSuccess).not.toBe(sent.clientRequestId);

    // Opening the drawer for a new member resets the form.
    resetMemberEditorForm(form);
    expect(form.clientRequestId).toMatch(uuid);
    expect(form.clientRequestId).not.toBe(afterSuccess);
    expect(createMemberEditorForm().clientRequestId).not.toBe(
      form.clientRequestId
    );
  });

  test("validates optional four-digit profile years", () => {
    expect(isValidOptionalYear("")).toBe(true);
    expect(isValidOptionalYear("2004")).toBe(true);
    expect(isValidOptionalYear("1899")).toBe(false);
    expect(isValidOptionalYear("200")).toBe(false);
    expect(isValidOptionalYear("year")).toBe(false);
  });

  test("compares applied member filter snapshots without serialization", () => {
    const filters = memberFilterSnapshot({
      query: "grace",
      status: "active",
      fellowshipGroupId: "group-1"
    });
    expect(sameMemberFilters(filters, { ...filters })).toBe(true);
    expect(sameMemberFilters(filters, { ...filters, query: "hope" })).toBe(false);
  });
});

function memberProfile() {
  return {
    id: "member-1",
    email: "member@example.com",
    displayName: "Member",
    phone: null,
    address: null,
    faithStartYear: null,
    baptizedYear: null,
    joinedChurchAt: null,
    emergencyContactName: null,
    emergencyContactPhone: null,
    status: "active" as const,
    roles: ["member" as const],
    appLocale: "en" as const,
    fellowshipGroupId: null,
    notificationSettings: {
      weeklyBulletin: true,
      sermonPublished: true,
      lifePostPublished: true,
      prayerUpdates: false
    },
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z"
  };
}
