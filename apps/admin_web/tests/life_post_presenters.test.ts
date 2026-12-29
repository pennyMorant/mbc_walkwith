import { renderComponent } from "./support/render_vue";

import {
  eventRegistrationCheckInMethodSchema,
  eventRegistrationStatusSchema,
  lifePostStatusSchema,
  lifePostTypeSchema,
  lifePostVisibilitySchema,
  type LifePost
} from "@mbc/api-contracts";
import { describe, expect, test } from "bun:test";

import { formatAdminDateTime } from "../src/core/i18n/date_time";
import { useI18n } from "../src/core/i18n/i18n";
import { lifeMessages } from "../src/core/i18n/life_messages";
import {
  formatLifePostWhen,
  lifeLabel,
  lifeLabelItems,
  lifePostAudienceLine,
  lifePostRegistrationCount
} from "../src/features/life-posts/life_post_presenters";

const locales = ["en", "es", "zh-Hans", "zh-Hant"] as const;
const english = (key: string) => lifeMessages.en[key] ?? key;
const chinese = (key: string) => lifeMessages["zh-Hans"][key] ?? key;

const codes = {
  type: lifePostTypeSchema.options,
  status: lifePostStatusSchema.options,
  visibility: lifePostVisibilitySchema.options,
  registrationStatus: eventRegistrationStatusSchema.options,
  checkInMethod: eventRegistrationCheckInMethodSchema.options,
  icon: ["church", "groups", "prayer", "giving", "meal", "event"]
} as const;

const sunday = {
  id: "life-sunday",
  revision: 0,
  sourceLocale: "en",
  type: "sunday",
  title: "Sunday Worship",
  body: "Join us.",
  meta: "Sunday 10:00 AM",
  location: "",
  iconName: "church",
  startsAt: "2026-05-10T17:00:00.000Z",
  endsAt: "2026-05-10T18:30:00.000Z",
  visibility: "public",
  imageMediaId: null,
  imageUrl: null,
  sort: 0,
  ctaLabel: null,
  ctaUrl: null,
  registrationEnabled: false,
  registrationCapacity: null,
  registrationDeadline: null,
  registrationAllowCancellation: true,
  registrationMaxPartySize: 1,
  registrationSummary: {
    enabled: false,
    capacity: null,
    registeredCount: 0,
    remainingCapacity: null,
    deadline: null,
    isOpen: false,
    allowCancellation: true,
    maxPartySize: 1
  },
  status: "published",
  updatedAt: "2026-05-10T18:00:00.000Z"
} satisfies LifePost;

const retreat = {
  ...sunday,
  id: "life-retreat",
  type: "event",
  title: "Family Retreat",
  visibility: "members",
  sort: 100,
  startsAt: null,
  endsAt: null,
  meta: "Saturday morning, Fellowship Hall",
  location: "",
  registrationEnabled: true,
  registrationCapacity: 40,
  registrationSummary: {
    ...sunday.registrationSummary,
    enabled: true,
    capacity: 40,
    registeredCount: 12,
    remainingCapacity: 28,
    isOpen: true
  }
} satisfies LifePost;

describe("life labels", () => {
  test("every code the Life API returns has a name in every locale", () => {
    for (const locale of locales) {
      const t = (key: string) => lifeMessages[locale][key] ?? key;
      for (const [group, values] of Object.entries(codes)) {
        for (const value of values) {
          const label = lifeLabel(t, group as keyof typeof codes, value);
          expect({ locale, group, value, named: label !== value }).toEqual({
            locale,
            group,
            value,
            named: true
          });
        }
      }
    }
  });

  test("every locale has the same Life copy, written for that language", () => {
    const keys = Object.keys(lifeMessages.en).sort();
    for (const locale of ["es", "zh-Hans", "zh-Hant"] as const) {
      expect(Object.keys(lifeMessages[locale]).sort()).toEqual(keys);
      for (const key of keys) {
        expect(lifeMessages[locale][key]?.trim()).toBeTruthy();
      }
    }
    for (const key of keys.filter((key) => key.startsWith("lifeLabel."))) {
      expect({ key, differs: chinese(key) !== english(key) }).toEqual({
        key,
        differs: true
      });
    }
  });

  test("filters put All first and name every other value", () => {
    const t = (key: string) =>
      key === "common.all" ? "All" : english(key);
    expect(lifeLabelItems(t, "status", ["", "draft", "needs_review"])).toEqual([
      { title: "All", value: "" },
      { title: "Draft", value: "draft" },
      { title: "Needs review", value: "needs_review" }
    ]);
  });
});

describe("shared retry label", () => {
  test("Retry is a word in every locale, not its key", () => {
    const i18n = useI18n();
    for (const locale of locales) {
      i18n.setLocale(locale);
      expect(i18n.t("common.retry")).not.toBe("common.retry");
    }
    i18n.setLocale("en");
  });
});

describe("life post presenters", () => {
  test("a same-day event names its day once, in the admin's language", () => {
    const zh = formatLifePostWhen(sunday, chinese, "zh-Hans");
    const start = formatAdminDateTime(sunday.startsAt, "zh-Hans");
    const day = start.split(" ")[0] ?? start;

    expect(zh.startsWith(start)).toBeTrue();
    expect(zh.split(day).length - 1).toBe(1);
    expect(zh).not.toContain("May");
    expect(formatLifePostWhen(sunday, english, "en")).toContain("May");
  });

  test("an event over several days names both days", () => {
    const zh = formatLifePostWhen(
      { ...sunday, endsAt: "2026-05-12T18:30:00.000Z" },
      chinese,
      "zh-Hans"
    );
    expect(zh).toContain(" – ");
    expect(zh).toContain(formatAdminDateTime("2026-05-12T18:30:00.000Z", "zh-Hans"));
  });

  test("without a start time the time note stands in, then Not scheduled", () => {
    expect(formatLifePostWhen(retreat, english, "en")).toBe(
      "Saturday morning, Fellowship Hall"
    );
    expect(formatLifePostWhen({ ...retreat, meta: "  " }, english, "en")).toBe(
      "Not scheduled"
    );
  });

  test("registrations say how many signed up against the limit", () => {
    expect(lifePostRegistrationCount(sunday, english)).toBe("Off");
    expect(lifePostRegistrationCount(retreat, english)).toBe("12/40");
    expect(
      lifePostRegistrationCount(
        {
          ...retreat,
          registrationSummary: { ...retreat.registrationSummary, capacity: null }
        },
        english
      )
    ).toBe("12, no limit");
  });

  test("the line under a title says who sees it and a raised priority", () => {
    const t = (key: string) =>
      key === "life.sort.veryImportant" ? "Very important" : english(key);
    expect(lifePostAudienceLine(sunday, t)).toBe("Everyone");
    expect(lifePostAudienceLine(retreat, t)).toBe("Members · Very important");
  });
});

// Loaded after the SFC plugin in ./support/render_vue is registered.
const LifePostLibraryCard = (
  await import("../src/features/life-posts/components/LifePostLibraryCard.vue")
).default;

function renderLibrary(width: number) {
  return renderComponent(LifePostLibraryCard, {
    width,
    props: {
      filters: { query: "", visibility: "", status: "" },
      filterState: {
        activeCount: { value: 0 },
        hasActiveFilters: { value: false },
        clear: () => {}
      },
      posts: [sunday, retreat],
      pages: { more: true, loading: false, load() {} },
      pending: false,
      error: null,
      refreshError: null,
      formatSchedule: (post: LifePost) => formatLifePostWhen(post, chinese, "zh-Hans")
    }
  });
}

describe("life post library", () => {
  test("fits five columns at 1280 and names types and statuses", async () => {
    const i18n = useI18n();
    i18n.setLocale("en");
    const html = await renderLibrary(1280);

    expect(html.match(/<th\b/g)?.length).toBe(5);
    expect(html).not.toContain(">Meta<");
    expect(html).not.toContain(">Updated<");
    expect(html).toContain("Sunday service");
    expect(html).toContain("Event");
    expect(html).not.toMatch(/>\s*sunday\s*</);
    expect(html).toContain("Everyone");
    expect(html).toContain("12/40");
  });

  test("phone records let the schedule wrap instead of cutting it short", async () => {
    const html = await renderLibrary(390);

    const record = html.slice(html.indexOf("admin-responsive-table__mobile"));

    expect(record).toContain("admin-mobile-record--wrap");
    expect(record).toContain(formatAdminDateTime(sunday.startsAt, "zh-Hans"));
    expect(record).toContain("Registrations: 12/40");
  });
});
