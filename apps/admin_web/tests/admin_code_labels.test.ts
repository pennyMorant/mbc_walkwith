import {
  courseEnrollmentStatusSchema,
  courseLessonStatusSchema,
  courseStatusSchema,
  discipleshipAssignmentStatusSchema,
  discipleshipJourneyStatusSchema,
  discipleshipTaskReferenceTypeSchema,
  discipleshipTaskStatusSchema,
  readingPlanAssignmentSourceTypeSchema,
  readingPlanAssignmentStatusSchema,
  readingPlanStatusSchema,
  readingPlanUserTypeSchema,
  readingPlanVisibilitySchema,
  servingAssignmentStatusSchema,
  servingAvailabilityStatusSchema,
  servingCheckInStatusSchema,
  servingStatusSchema,
  jobStatusSchema,
  jobTypeSchema,
  notificationAudienceSchema,
  notificationDeliveryStatusSchema,
  careFollowUpStatusSchema,
  carePrivacyLevelSchema,
  careRequestStatusSchema,
  newcomerConversionStatusSchema,
  newcomerFollowUpStatusSchema,
  newcomerStatusSchema,
  prayerStatusSchema,
  groupApplicationStatusSchema,
  groupAttendanceStatusSchema,
  groupMaterialTypeSchema,
  groupMembershipStatusSchema,
  groupTaskStatusSchema,
  ministryGroupStatusSchema,
  memberRoleSchema,
  memberStatusSchema,
  adminRoleSchema,
  adminUserStatusSchema
} from "@mbc/api-contracts";
import { describe, expect, test } from "bun:test";

import { auditMessages, auditVerbs } from "../src/core/i18n/audit_messages";
import { careMessages } from "../src/core/i18n/care_messages";
import {
  codeLabel,
  codeLabelItems,
  codeLabelOrPhrase,
  readableCode
} from "../src/core/i18n/code_labels";
import { commonLabelMessages } from "../src/core/i18n/common_label_messages";
import { groupMessages } from "../src/core/i18n/group_messages";
import { jobMessages } from "../src/core/i18n/job_messages";
import { ministryLabelMessages as ministry } from "../src/core/i18n/ministry_label_messages";
import { notificationMessages } from "../src/core/i18n/notification_messages";
import { resourceMessages } from "../src/core/i18n/resource_messages";
import type { AppLocale } from "../src/core/i18n/i18n";
import { memberMessages } from "../src/core/i18n/member_messages";

type Messages = Record<AppLocale, Record<string, string>>;

const locales = ["en", "es", "zh-Hans", "zh-Hant"] as const;

/** Every code a feature shows, with the file and prefix that name it. */
const namedCodes: Array<[string, Messages, string, readonly string[]]> = [
  ["visibility", commonLabelMessages, "visibilityLabel", ["public", "members", "group", "private"]],
  ["member status", memberMessages, "memberLabel.status", memberStatusSchema.options],
  ["member role", memberMessages, "memberLabel.role", memberRoleSchema.options],
  ["admin role", memberMessages, "adminUserLabel.role", adminRoleSchema.options],
  ["admin status", memberMessages, "adminUserLabel.status", adminUserStatusSchema.options],
  ["group status", groupMessages, "groupLabel.status", ministryGroupStatusSchema.options],
  ["group application", groupMessages, "groupLabel.application", groupApplicationStatusSchema.options],
  ["group membership", groupMessages, "groupLabel.membership", groupMembershipStatusSchema.options],
  ["group material type", groupMessages, "groupLabel.materialType", groupMaterialTypeSchema.options],
  ["group material status", groupMessages, "groupLabel.task", groupTaskStatusSchema.options],
  ["group attendance", groupMessages, "groupLabel.attendance", groupAttendanceStatusSchema.options],
  ["prayer status", careMessages, "prayerLabel.status", prayerStatusSchema.options],
  ["care status", careMessages, "careLabel.status", careRequestStatusSchema.options],
  ["care privacy", careMessages, "careLabel.privacy", carePrivacyLevelSchema.options],
  ["care follow-up", careMessages, "careLabel.followUp", careFollowUpStatusSchema.options],
  ["newcomer status", careMessages, "newcomerLabel.status", newcomerStatusSchema.options],
  ["newcomer follow-up", careMessages, "newcomerLabel.followUp", newcomerFollowUpStatusSchema.options],
  ["newcomer conversion", careMessages, "newcomerLabel.conversion", newcomerConversionStatusSchema.options],
  ["notification status", notificationMessages, "notificationLabel.status", notificationDeliveryStatusSchema.options],
  ["notification audience", notificationMessages, "notificationLabel.audience", notificationAudienceSchema.options],
  [
    "notification setting",
    notificationMessages,
    "notificationLabel.preference",
    ["weeklyBulletin", "sermonPublished", "lifePostPublished", "prayerUpdates"]
  ],
  ["job status", jobMessages, "jobLabel.status", jobStatusSchema.options],
  ["job kind", jobMessages, "jobLabel.type", jobTypeSchema.options],
  ["job failure", jobMessages, "jobLabel.lifecycle", ["failed_recoverable", "failed_terminal"]],
  ["pipeline check", jobMessages, "jobLabel.check", ["ready", "warning", "blocked"]],
  ["audit action", auditMessages, "auditLabel.verb", auditVerbs],
  ["journey status", ministry, "discipleshipLabel.journeyStatus", discipleshipJourneyStatusSchema.options],
  ["journey assignment status", ministry, "discipleshipLabel.assignmentStatus", discipleshipAssignmentStatusSchema.options],
  ["journey source", ministry, "discipleshipLabel.source", ["member", "newcomer"]],
  ["journey task status", ministry, "discipleshipLabel.taskStatus", discipleshipTaskStatusSchema.options],
  ["journey task kind", ministry, "discipleshipLabel.reference", discipleshipTaskReferenceTypeSchema.options],
  ["reading plan status", ministry, "readingPlanLabel.status", readingPlanStatusSchema.options],
  ["reading plan visibility", ministry, "readingPlanLabel.visibility", readingPlanVisibilitySchema.options],
  ["reading plan assignment status", ministry, "readingPlanLabel.assignmentStatus", readingPlanAssignmentStatusSchema.options],
  ["reading plan source", ministry, "readingPlanLabel.source", readingPlanAssignmentSourceTypeSchema.options],
  ["reading plan reader", ministry, "readingPlanLabel.userType", readingPlanUserTypeSchema.options],
  ["serving assignment status", ministry, "servingLabel.assignmentStatus", servingAssignmentStatusSchema.options],
  ["serving availability", ministry, "servingLabel.availability", servingAvailabilityStatusSchema.options],
  ["serving check-in", ministry, "servingLabel.checkIn", servingCheckInStatusSchema.options],
  ["serving team status", ministry, "servingLabel.setupStatus", servingStatusSchema.options],
  ["course status", ministry, "courseLabel.status", courseStatusSchema.options],
  ["lesson status", ministry, "courseLabel.lessonStatus", courseLessonStatusSchema.options],
  ["enrollment status", ministry, "courseLabel.enrollmentStatus", courseEnrollmentStatusSchema.options],
  [
    "record type",
    resourceMessages,
    "resourceLabel",
    Object.keys(resourceMessages.en).map((key) => key.replace("resourceLabel.", ""))
  ]
];

/** Words Spanish writes as English does. */
const sameInSpanish = new Set(["Pastor"]);
// Characters only Simplified Chinese writes; Traditional uses another form.
const simplifiedOnly = /[们说时间设务开关这发组态审签计队联来访处会员读结动报课讲经门训败胜对账确认请归档隐启运择绝转换项无状统导删编辑选显览负责见级类问题证书个页数据记录购为习惯阅]/;

function translator(messages: Messages, locale: AppLocale) {
  return (key: string) => messages[locale][key] ?? key;
}

describe("admin code labels", () => {
  test("names a code; an unnamed one shows as written, or as a phrase where asked", () => {
    const t = (key: string) => ({ "demoLabel.status.pending": "Awaiting review" })[key] ?? key;
    expect(codeLabel(t, "demoLabel.status", "pending")).toBe("Awaiting review");
    expect(codeLabel(t, "demoLabel.status", "needs_follow_up")).toBe("needs_follow_up");
    expect(codeLabelOrPhrase(t, "demoLabel.status", "needs_follow_up")).toBe("Needs follow up");
    expect(readableCode("sermon.update")).toBe("Sermon update");
    expect(readableCode("life_post.registrations.export")).toBe(
      "Life post registrations export"
    );
  });

  test("lists select items, with the all choice first for filters", () => {
    const t = (key: string) => ({ "demo.open_now": "Open now", "common.all": "All" })[key] ?? key;
    expect(codeLabelItems(t, "demo", ["", "open_now"], "Everyone")).toEqual([
      { title: "Everyone", value: "" },
      { title: "Open now", value: "open_now" }
    ]);
    expect(codeLabelItems(t, "demo", ["open_now"], "Everyone")).toEqual([
      { title: "Everyone", value: "" },
      { title: "Open now", value: "open_now" }
    ]);
    expect(codeLabelItems(t, "demo", ["", "open_now"])).toEqual([
      { title: "All", value: "" },
      { title: "Open now", value: "open_now" }
    ]);
  });

  test.each(namedCodes)("names every %s in all four languages", (_, messages, prefix, codes) => {
    for (const code of codes) {
      const key = `${prefix}.${code}`;
      for (const locale of locales) {
        expect(messages[locale][key]?.trim(), `${locale} ${key}`).toBeTruthy();
      }
      const english = messages.en[key]!;
      if (!sameInSpanish.has(english)) {
        expect(messages.es[key], `es ${key} reads as English`).not.toBe(english);
      }
      expect(messages["zh-Hant"][key], `zh-Hant ${key}`).not.toMatch(simplifiedOnly);
    }
  });

  test("gives members and prayer requests their own word for pending", () => {
    const zh = translator(memberMessages, "zh-Hans");
    expect(codeLabel(zh, "memberLabel.status", "pending")).toBe("待审核");
    for (const locale of ["zh-Hans", "zh-Hant"] as const) {
      const prayer = codeLabel(translator(careMessages, locale), "prayerLabel.status", "pending");
      expect(prayer).toMatch(/^待審核$|^待审核$/);
      // The attendance word a serving check-in uses, never a prayer's.
      expect(prayer).not.toMatch(/到岗|到崗/);
    }
    expect(codeLabel(translator(careMessages, "en"), "careLabel.status", "resolved")).toBe(
      "Resolved"
    );
    expect(codeLabel(translator(memberMessages, "en"), "memberLabel.role", "member")).toBe(
      "Member"
    );
  });
});
