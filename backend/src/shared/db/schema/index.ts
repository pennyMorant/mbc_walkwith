import * as admin from "./admin.js";
import * as audit from "./audit.js";
import * as bibleKnowledge from "./bible_knowledge.js";
import * as bibleVerseNotes from "./bible_verse_notes.js";
import * as care from "./care.js";
import * as churchDirectory from "./church_directory.js";
import * as contentLocalization from "./content_localization.js";
import * as courses from "./courses.js";
import * as eventRecaps from "./event_recaps.js";
import * as giving from "./giving.js";
import * as groups from "./groups.js";
import * as life from "./life.js";
import * as media from "./media.js";
import * as members from "./members.js";
import * as newcomers from "./newcomers.js";
import * as notifications from "./notifications.js";
import * as prayer from "./prayer.js";
import * as rateLimits from "./rate_limits.js";
import * as readingPlans from "./reading_plans.js";
import * as sermonDiscussionGuides from "./sermon_discussion_guides.js";
import * as sermons from "./sermons.js";
import * as serving from "./serving.js";
import * as settings from "./settings.js";
import * as worship from "./worship.js";

// The Drizzle client's schema: every table from the domain files. Import a
// table from its domain file, not from here.
export const schema = {
  ...admin,
  ...audit,
  ...bibleKnowledge,
  ...bibleVerseNotes,
  ...care,
  ...churchDirectory,
  ...contentLocalization,
  ...courses,
  ...eventRecaps,
  ...giving,
  ...groups,
  ...life,
  ...media,
  ...members,
  ...newcomers,
  ...notifications,
  ...prayer,
  ...rateLimits,
  ...readingPlans,
  ...sermonDiscussionGuides,
  ...sermons,
  ...serving,
  ...settings,
  ...worship
};
