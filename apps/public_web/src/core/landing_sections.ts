import type {
  PublicLandingAction,
  PublicLandingFact,
  PublicLandingResponse
} from "@mbc/api-contracts";

/** The sections that render only when they have something to show. */
export type LandingSectionId =
  | "service"
  | "mission"
  | "schedule"
  | "events"
  | "gallery"
  | "people"
  | "new"
  | "app";

/** What a first-time visitor looks for, shown on the first screen. */
export type LandingVisit = {
  times: PublicLandingFact[];
  address: string;
  directions: PublicLandingAction | null;
  contacts: PublicLandingAction[];
};

export type LandingPlan = {
  sections: ReadonlySet<LandingSectionId>;
  heroKicker: string;
  heroActions: PublicLandingAction[];
  entranceActions: PublicLandingAction[];
  appActions: PublicLandingAction[];
  footerActions: PublicLandingAction[];
  visit: LandingVisit;
  /** Social and other links; phone and email are on the first screen. */
  footerLinks: PublicLandingAction[];
};

// Always on the page: the hero, the main landmark and the footer.
const permanentAnchors = ["top", "main-content", "contact"];
const firstScreenKinds = new Set<PublicLandingAction["kind"]>([
  "map",
  "phone",
  "email"
]);

/**
 * Decides what the landing page shows: sections with no content are left
 * out, a button to a left-out section is dropped, each destination gets one
 * button (in page order), and the church facts go to the first screen.
 */
export function planLanding(content: PublicLandingResponse): LandingPlan {
  const sections = new Set<LandingSectionId>();
  if (hasText(content.service.title, content.service.body, content.service.imageUrl)) {
    sections.add("service");
  }
  if (content.mission.pillars.length > 0) sections.add("mission");
  if (content.schedule.items.length > 0) sections.add("schedule");
  if (content.events.items.length > 0) sections.add("events");
  if (content.gallery.items.length > 0) sections.add("gallery");
  if (content.people.items.length > 0) sections.add("people");
  if (hasText(content.app.title, content.app.body)) sections.add("app");

  const anchors = new Set<string>([...permanentAnchors, ...sections]);
  const seen = new Set<string>();
  const ways = (actions: PublicLandingAction[]) =>
    actions.filter((action) => {
      if (action.kind === "anchor" && !anchors.has(action.href.slice(1))) {
        return false;
      }
      if (seen.has(action.href)) {
        return false;
      }
      seen.add(action.href);
      return true;
    });

  const heroActions = ways(content.hero.primaryActions);
  // A next step that only points back to this section goes nowhere.
  const entranceActions = ways(
    content.entrance.actions.filter((action) => action.href !== "#new")
  );
  if (entranceActions.length > 0) {
    sections.add("new");
  }

  return {
    sections,
    heroKicker: heroKicker(content.hero.kicker, content.hero.title),
    heroActions,
    entranceActions,
    appActions: sections.has("app") ? ways(content.app.actions) : [],
    footerActions: ways(content.footerActions),
    visit: {
      times: content.service.facts.filter((fact) => fact.label.trim()),
      address: content.contact.address.trim(),
      directions:
        content.service.actions.find((action) => action.kind === "map") ?? null,
      contacts: content.contact.links.filter(
        (link) => link.kind === "phone" || link.kind === "email"
      )
    },
    footerLinks: content.contact.links.filter(
      (link) => !firstScreenKinds.has(link.kind)
    )
  };
}

export function hasVisitDetails(visit: LandingVisit) {
  return Boolean(
    visit.times.length ||
      visit.address ||
      visit.directions ||
      visit.contacts.length
  );
}

/** The line above the title, unless it would repeat the title. */
function heroKicker(kicker: string, title: string) {
  const text = kicker.trim();
  return normalized(text) === normalized(title) ? "" : text;
}

function normalized(value: string) {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

function hasText(...values: string[]) {
  return values.some((value) => value.trim() !== "");
}
