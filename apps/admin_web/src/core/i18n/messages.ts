import { auditChangeMessages } from "./audit_change_messages";
import { aiMessages } from "./ai_messages";
import { apiErrorMessages } from "./api_error_messages";
import { auditMessages } from "./audit_messages";
import { bibleContentMessages } from "./bible_content_messages";
import { careMessages } from "./care_messages";
import { commonLabelMessages } from "./common_label_messages";
import { commonMessages } from "./common_messages";
import { confirmMessages } from "./confirm_messages";
import { contentToolsMessages } from "./content_tools_messages";
import { dashboardMessages } from "./dashboard_messages";
import { directoryMessages } from "./directory_messages";
import { emptyMessages } from "./empty_messages";
import { eventRecapMessages } from "./event_recap_messages";
import { filterMessages } from "./filter_messages";
import { formMessages } from "./form_messages";
import { givingMessages } from "./giving_messages";
import { groupMessages } from "./group_messages";
import { growthMessages } from "./growth_messages";
import { lifeMessages } from "./life_messages";
import { mediaMessages } from "./media_messages";
import { memberMessages } from "./member_messages";
import { ministryLabelMessages } from "./ministry_label_messages";
import { notificationMessages } from "./notification_messages";
import { prayerMessages } from "./prayer_messages";
import { readingPlanMessages } from "./reading_plan_messages";
import { resourceMessages } from "./resource_messages";
import { sermonMessages } from "./sermon_messages";
import { servingMessages } from "./serving_messages";
import { settingsMessages } from "./settings_messages";
import { settingsPageMessages } from "./settings_page_messages";
import { shellMessages } from "./shell_messages";
import { userMessages } from "./user_messages";
import { worshipMessages } from "./worship_messages";
import type { AppLocale } from "./i18n";

export type Messages = Record<string, string>;

/**
 * Every admin text, in the file of the page or the subject it belongs to.
 * A key is in one file only (`tests/admin_messages.test.ts`), so one page's
 * word never replaces another's. A page loads one language of these
 * (`locale_messages.ts`).
 */
export const messageFiles: Array<Record<AppLocale, Messages>> = [
  auditChangeMessages,
  aiMessages,
  apiErrorMessages,
  auditMessages,
  bibleContentMessages,
  careMessages,
  commonLabelMessages,
  commonMessages,
  confirmMessages,
  contentToolsMessages,
  dashboardMessages,
  directoryMessages,
  emptyMessages,
  eventRecapMessages,
  filterMessages,
  formMessages,
  givingMessages,
  groupMessages,
  growthMessages,
  lifeMessages,
  mediaMessages,
  memberMessages,
  ministryLabelMessages,
  notificationMessages,
  prayerMessages,
  readingPlanMessages,
  resourceMessages,
  sermonMessages,
  servingMessages,
  settingsMessages,
  settingsPageMessages,
  shellMessages,
  userMessages,
  worshipMessages
];

export function messagesIn(locale: AppLocale): Messages {
  return Object.assign({}, ...messageFiles.map((file) => file[locale]));
}
