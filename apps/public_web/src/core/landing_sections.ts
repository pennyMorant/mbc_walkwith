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

/** A top-bar link; its label is page chrome, localized by the page. */
export type LandingNavLinkId = "visit" | "about" | "app" | "contact";

export type LandingNavLink = {
  id: LandingNavLinkId;
  href: string;
};

export type LandingNav = {
  links: LandingNavLink[];
  /** The one "I'm new" button: the first hero action. */
  primary: PublicLandingAction | null;
};

export type LandingPlan = {
  sections: ReadonlySet<LandingSectionId>;
  heroKicker: string;
  heroActions: PublicLandingAction[];
  /** The quieter "Service times" link on the first screen, if it leads somewhere new. */
  serviceTimesHref: string | null;
  entranceActions: PublicLandingAction[];
  appActions: PublicLandingAction[];
  footerActions: PublicLandingAction[];
  nav: LandingNav;
  /** The church facts: on the visit bar, and repeated in the footer. */
  visit: LandingVisit;
  /** Social and other links; phone and email are part of `visit`. */
  footerLinks: PublicLandingAction[];
};

// Always on the page: the hero, the main landmark and the footer.
const permanentAnchors = ["top", "main-content", "contact"];
const factKinds = new Set<PublicLandingAction["kind"]>(["map", "phone", "email"]);

// Each top-bar link goes to the first of its sections that renders.
const navTargets: ReadonlyArray<[LandingNavLinkId, LandingSectionId[]]> = [
  ["visit", ["service", "schedule"]],
  ["about", ["mission", "people"]],
  ["app", ["app"]]
];

// "Service times" leads to the weekly schedule, or else the first-visit section.
const serviceTimesTargets: LandingSectionId[] = ["schedule", "service"];

/**
 * Decides what the landing page shows: sections with no content are left
 * out, a button to a left-out section is dropped, each destination gets one
 * button (in page order), the top bar links only to sections that render,
 * and the church facts go to the visit bar and the footer.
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
  sections.add("new");

  // The App and the next steps are only worth showing with their own buttons,
  // and which buttons are left depends on the sections shown: plan with both,
  // then again without one that has none.
  let actions = planActions(content, sections);
  if (!actions.app.some((action) => action.kind === "external_link")) {
    sections.delete("app");
    actions = planActions(content, sections);
  }
  if (actions.entrance.length === 0) {
    sections.delete("new");
    actions = planActions(content, sections);
  }

  const heroHrefs = new Set(actions.hero.map((action) => action.href));
  const serviceTimesSection = serviceTimesTargets.find(
    (id) => sections.has(id) && !heroHrefs.has(`#${id}`)
  );

  return {
    sections,
    heroKicker: heroKicker(content.hero.kicker, content.hero.title),
    heroActions: actions.hero,
    serviceTimesHref: serviceTimesSection ? `#${serviceTimesSection}` : null,
    entranceActions: actions.entrance,
    appActions: actions.app,
    footerActions: actions.footer,
    nav: navPlan(sections, actions.hero[0] ?? null),
    visit: {
      times: content.service.facts.filter((fact) => fact.label.trim()),
      address: content.contact.address.trim(),
      directions:
        content.service.actions.find((action) => action.kind === "map") ?? null,
      contacts: content.contact.links.filter(
        (link) => link.kind === "phone" || link.kind === "email"
      )
    },
    footerLinks: content.contact.links.filter((link) => !factKinds.has(link.kind))
  };
}

/** The buttons that lead somewhere on a page of these sections, one per destination. */
function planActions(
  content: PublicLandingResponse,
  sections: ReadonlySet<LandingSectionId>
) {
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

  // Page order: the first screen, the App, the next steps, the footer.
  return {
    hero: ways(content.hero.primaryActions),
    app: sections.has("app") ? ways(content.app.actions) : [],
    // A next step that only points back to its own section goes nowhere.
    entrance: ways(
      content.entrance.actions.filter((action) => action.href !== "#new")
    ),
    footer: ways(content.footerActions)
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

/** Links to sections that render, minus the one the "I'm new" button covers. */
function navPlan(
  sections: ReadonlySet<LandingSectionId>,
  primary: PublicLandingAction | null
): LandingNav {
  const links: LandingNavLink[] = [];
  for (const [id, targets] of navTargets) {
    const target = targets.find((section) => sections.has(section));
    if (target) links.push({ id, href: `#${target}` });
  }
  links.push({ id: "contact", href: "#contact" });
  return {
    links: links.filter((link) => link.href !== primary?.href),
    primary
  };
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
