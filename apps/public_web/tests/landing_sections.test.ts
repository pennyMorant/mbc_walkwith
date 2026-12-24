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
    expect([...plan.sections].sort()).toEqual(["app", "mission", "service"]);
    expect(hasVisitDetails(plan.visit)).toBe(false);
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
        app: { ...base.app, actions: [action("app-notify", "#contact")] }
      })
    );
    expect(plan.heroActions.map((item) => item.id)).toEqual(["hero-new"]);
    expect(plan.entranceActions.map((item) => item.id)).toEqual([
      "entrance-form"
    ]);
    expect(plan.sections.has("new")).toBe(true);
    expect(plan.appActions.map((item) => item.id)).toEqual(["app-notify"]);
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
    // The footer keeps the other links; phone and email are not repeated.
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
