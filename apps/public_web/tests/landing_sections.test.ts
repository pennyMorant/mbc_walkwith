import type {
  PublicLandingAction,
  PublicLandingResponse
} from "@mbc/api-contracts";
import { describe, expect, test } from "bun:test";

import { hasVisitDetails, planLanding } from "../src/core/landing_sections";

function action(
  id: string,
  href: string,
  kind: PublicLandingAction["kind"] = "anchor"
): PublicLandingAction {
  return {
    id,
    title: id,
    subtitle: null,
    href,
    iconName: "mdi-circle",
    kind,
    target: kind === "map" ? "new_tab" : "same_tab",
    sort: 0
  };
}

// The default page: copy in every section, but no schedule, people,
// photos, events, next steps or church facts yet.
function landing(overrides: Partial<PublicLandingResponse> = {}) {
  const base = {
    hero: {
      kicker: "Example Church",
      title: "Example Church",
      mission: "Love God, love people",
      body: "Welcome.",
      imageUrl: "",
      primaryActions: [action("hero-new", "#service")]
    },
    mission: {
      eyebrow: "",
      title: "Mission",
      body: "",
      pillars: [{ title: "Love God", body: "", iconName: "mdi-heart" }]
    },
    service: {
      eyebrow: "Your first visit",
      title: "Welcome",
      body: "",
      imageUrl: "",
      facts: [],
      actions: []
    },
    schedule: { eyebrow: "", title: "Weekly", body: "", items: [] },
    people: { eyebrow: "", title: "People", body: "", items: [] },
    events: { eyebrow: "", title: "Events", body: "", emptyText: "", items: [] },
    gallery: { eyebrow: "", title: "Photos", body: "", items: [] },
    entrance: { eyebrow: "", title: "Next steps", body: "", actions: [] },
    app: {
      eyebrow: "",
      title: "The App",
      body: "",
      previewTitle: "",
      previewItems: [],
      highlights: [],
      actions: []
    },
    contact: {
      eyebrow: "",
      title: "Example Church",
      body: "",
      address: "",
      links: [],
      copyright: ""
    },
    footerActions: [action("footer-top", "#top")]
  };
  return { ...base, ...overrides } as unknown as PublicLandingResponse;
}

describe("landing plan", () => {
  test("leaves out sections with nothing to show", () => {
    const plan = planLanding(landing());
    // The App copy alone is not enough: without a store link it is left out.
    expect([...plan.sections].sort()).toEqual(["mission", "service"]);
    expect(plan.appActions).toEqual([]);
    expect(hasVisitDetails(plan.visit)).toBe(false);
  });

  test("shows the App section only with a store link", () => {
    const base = landing();
    const onlyAnchor = planLanding(
      landing({ app: { ...base.app, actions: [action("app-contact", "#contact")] } })
    );
    expect(onlyAnchor.sections.has("app")).toBe(false);
    expect(onlyAnchor.appActions).toEqual([]);

    const store = action("app-ios", "https://apps.example.com/ios", "external_link");
    const withStore = planLanding(landing({ app: { ...base.app, actions: [store] } }));
    expect(withStore.sections.has("app")).toBe(true);
    expect(withStore.appActions.map((item) => item.id)).toEqual(["app-ios"]);
  });

  test("a hero button leads to the next steps when they show", () => {
    const base = landing();
    const hero = { ...base.hero, primaryActions: [action("hero-new", "#new")] };
    const form = action("entrance-form", "https://forms.example.org/visit", "external_link");
    const shown = planLanding(
      landing({ hero, entrance: { ...base.entrance, actions: [form] } })
    );
    expect(shown.heroActions.map((item) => item.id)).toEqual(["hero-new"]);
    expect(shown.nav.primary?.id).toBe("hero-new");
    expect(shown.sections.has("new")).toBe(true);

    // Without next steps the button would lead nowhere.
    const hidden = planLanding(landing({ hero }));
    expect(hidden.heroActions).toEqual([]);
    expect(hidden.sections.has("new")).toBe(false);
  });

  test("leaves out the App section when its store link is already above it", () => {
    const base = landing();
    const store = "https://apps.example.com/ios";
    const plan = planLanding(
      landing({
        hero: {
          ...base.hero,
          primaryActions: [
            action("hero-store", store, "external_link"),
            action("hero-app", "#app")
          ]
        },
        app: {
          ...base.app,
          actions: [action("app-ios", store, "external_link"), action("app-contact", "#contact")]
        },
        entrance: { ...base.entrance, actions: [action("entrance-contact", "#contact")] }
      })
    );
    expect(plan.sections.has("app")).toBe(false);
    expect(plan.appActions).toEqual([]);
    expect(plan.heroActions.map((item) => item.id)).toEqual(["hero-store"]);
    expect(plan.nav.links.some((link) => link.id === "app")).toBe(false);
    // A button the left-out section held goes to the next one that has it.
    expect(plan.entranceActions.map((item) => item.id)).toEqual(["entrance-contact"]);
    expect(plan.sections.has("new")).toBe(true);
  });

  test("drops buttons to left-out sections and keeps one per destination", () => {
    const base = landing();
    const plan = planLanding(
      landing({
        hero: {
          ...base.hero,
          primaryActions: [
            action("hero-new", "#service"),
            action("hero-people", "#people"),
            action("hero-again", "#service")
          ]
        },
        entrance: {
          ...base.entrance,
          actions: [
            action("entrance-new", "#service"),
            action("entrance-self", "#new"),
            action("entrance-form", "https://forms.example.org/visit", "external_link")
          ]
        },
        app: {
          ...base.app,
          actions: [
            action("app-ios", "https://apps.example.com/ios", "external_link"),
            action("app-notify", "#contact"),
            action("app-again", "#service")
          ]
        }
      })
    );
    expect(plan.heroActions.map((item) => item.id)).toEqual(["hero-new"]);
    expect(plan.entranceActions.map((item) => item.id)).toEqual([
      "entrance-form"
    ]);
    expect(plan.sections.has("new")).toBe(true);
    // The App comes before the next steps on the page.
    expect(plan.appActions.map((item) => item.id)).toEqual(["app-ios", "app-notify"]);
    expect(plan.footerActions.map((item) => item.id)).toEqual(["footer-top"]);
  });

  test("hides next steps when none of them lead anywhere", () => {
    const base = landing();
    const plan = planLanding(
      landing({
        entrance: { ...base.entrance, actions: [action("entrance-app", "#gallery")] }
      })
    );
    expect(plan.sections.has("new")).toBe(false);
    expect(plan.entranceActions).toEqual([]);
  });

  test("links the top bar only to sections that render", () => {
    const base = landing();
    const minimal = planLanding(landing());
    // The first visit is the "I'm new" destination, so the bar does not repeat it.
    expect(minimal.nav.primary?.id).toBe("hero-new");
    expect(minimal.nav.links).toEqual([
      { id: "about", href: "#mission" },
      { id: "contact", href: "#contact" }
    ]);

    const bare = planLanding(
      landing({
        hero: { ...base.hero, primaryActions: [] },
        service: { ...base.service, title: "", body: "" },
        mission: { ...base.mission, pillars: [] },
        schedule: {
          ...base.schedule,
          items: [
            {
              id: "prayer",
              title: "Prayer",
              dayLabel: "Wednesday",
              timeLabel: "19:30",
              location: "",
              detail: "",
              iconName: "mdi-hands-pray",
              sort: 0
            }
          ]
        },
        app: {
          ...base.app,
          actions: [action("app-ios", "https://apps.example.com/ios", "external_link")]
        }
      })
    );
    expect(bare.nav.primary).toBeNull();
    expect(bare.nav.links).toEqual([
      { id: "visit", href: "#schedule" },
      { id: "app", href: "#app" },
      { id: "contact", href: "#contact" }
    ]);
    for (const link of bare.nav.links) {
      const target = link.href.slice(1);
      expect(target === "contact" || bare.sections.has(target as never)).toBe(true);
    }
  });

  test("offers the quieter service-times link only where it leads somewhere new", () => {
    const base = landing();
    // The first visit is already "I'm new"; with no schedule there is nowhere new.
    expect(planLanding(landing()).serviceTimesHref).toBeNull();

    const schedule = {
      ...base.schedule,
      items: [
        {
          id: "prayer",
          title: "Prayer",
          dayLabel: "Wednesday",
          timeLabel: "19:30",
          location: "",
          detail: "",
          iconName: "mdi-hands-pray",
          sort: 0
        }
      ]
    };
    expect(planLanding(landing({ schedule })).serviceTimesHref).toBe("#schedule");
    expect(
      planLanding(landing({ hero: { ...base.hero, primaryActions: [] } })).serviceTimesHref
    ).toBe("#service");
  });

  test("puts the service time, address, directions and contact on the first screen", () => {
    const base = landing();
    const map = action("church-map", "https://maps.example.org/?q=hall", "map");
    // planLanding reads the kind; the href is a placeholder.
    const phone = action("church-phone", "tel:phone-number", "phone");
    const email = action("church-email", "mailto:office@example.org", "email");
    const social = action(
      "contact-video",
      "https://video.example.org/church",
      "external_link"
    );
    const plan = planLanding(
      landing({
        service: {
          ...base.service,
          facts: [
            { id: "sunday", label: "Sunday 10:00", iconName: "mdi-clock", sort: 0 },
            { id: "blank", label: " ", iconName: "mdi-clock", sort: 0 }
          ],
          actions: [map]
        },
        contact: {
          ...base.contact,
          address: " Example Hall ",
          links: [phone, email, social]
        }
      })
    );
    expect(plan.visit.times.map((fact) => fact.id)).toEqual(["sunday"]);
    expect(plan.visit.address).toBe("Example Hall");
    expect(plan.visit.directions?.id).toBe("church-map");
    expect(plan.visit.contacts.map((link) => link.id)).toEqual([
      "church-phone",
      "church-email"
    ]);
    // The footer repeats these facts from `visit` and adds the other links.
    expect(plan.footerLinks.map((link) => link.id)).toEqual(["contact-video"]);
    expect(hasVisitDetails(plan.visit)).toBe(true);
  });

  test("shows the line above the title only when it says something else", () => {
    const base = landing();
    expect(planLanding(landing()).heroKicker).toBe("");
    expect(
      planLanding(
        landing({ hero: { ...base.hero, kicker: "  example   church " } })
      ).heroKicker
    ).toBe("");
    expect(
      planLanding(
        landing({ hero: { ...base.hero, title: "示例教会" } })
      ).heroKicker
    ).toBe("Example Church");
  });
});
