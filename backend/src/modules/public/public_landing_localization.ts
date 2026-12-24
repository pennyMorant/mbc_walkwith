import {
  publicLandingContentSchema,
  type PublicLandingAction,
  type PublicLandingResponse,
  type SupportedLocale
} from "@mbc/api-contracts";

export function localizePublicLandingContent(
  base: PublicLandingResponse,
  locale: SupportedLocale,
  text: LocalizedLandingText
): PublicLandingResponse {
  const content = {
    ...base,
    locale,
    identity: {
      ...base.identity,
      ...text.identity
    },
    brandAction: localizeAction(base.brandAction, text.actions["brand-home"]),
    navigation: base.navigation.map((item) =>
      localizeAction(item, text.actions[item.id])
    ),
    headerActions: base.headerActions.map((item) =>
      localizeAction(item, text.actions[item.id])
    ),
    mobileActions: base.mobileActions.map((item) =>
      localizeAction(item, text.actions[item.id])
    ),
    hero: {
      ...base.hero,
      ...text.hero,
      primaryActions: base.hero.primaryActions.map((item) =>
        localizeAction(item, text.actions[item.id])
      ),
      quickActions: base.hero.quickActions.map((item) =>
        localizeAction(item, text.actions[item.id])
      )
    },
    mission: {
      ...base.mission,
      eyebrow: text.mission.eyebrow,
      title: text.mission.title,
      body: text.mission.body,
      pillars: base.mission.pillars.map((pillar, index) => ({
        ...pillar,
        title: text.mission.pillars[index]?.[0] ?? pillar.title,
        body: text.mission.pillars[index]?.[1] ?? pillar.body
      }))
    },
    service: {
      ...base.service,
      eyebrow: text.service.eyebrow,
      title: text.service.title,
      body: text.service.body,
      facts: base.service.facts.map((item, index) => ({
        ...item,
        label: text.service.facts[index] ?? item.label
      })),
      actions: base.service.actions.map((item) =>
        localizeAction(item, text.actions[item.id])
      )
    },
    schedule: {
      ...base.schedule,
      ...text.schedule
    },
    people: {
      ...base.people,
      ...text.people
    },
    events: {
      ...base.events,
      ...text.events,
      items: []
    },
    gallery: {
      ...base.gallery,
      ...text.gallery,
      items: []
    },
    entrance: {
      ...base.entrance,
      eyebrow: text.entrance.eyebrow,
      title: text.entrance.title,
      body: text.entrance.body,
      actions: base.entrance.actions.map((item) =>
        localizeAction(item, text.actions[item.id])
      )
    },
    app: {
      ...base.app,
      title: text.app.title,
      body: text.app.body,
      previewItems: text.app.previewItems,
      highlights: base.app.highlights.map((item, index) => ({
        ...item,
        title: text.app.highlights[index]?.[0] ?? item.title,
        body: text.app.highlights[index]?.[1] ?? item.body
      })),
      actions: base.app.actions.map((item) =>
        localizeAction(item, text.actions[item.id])
      )
    },
    contact: {
      ...base.contact,
      ...text.contact
    },
    footerActions: base.footerActions.map((item) =>
      localizeAction(item, text.actions[item.id])
    )
  };

  return publicLandingContentSchema.parse(content);
}

function localizeAction(
  item: PublicLandingAction,
  text?: readonly [string, string?]
): PublicLandingAction {
  if (!text) {
    return item;
  }
  return {
    ...item,
    title: text[0],
    subtitle: text.length > 1 ? text[1] ?? null : item.subtitle
  };
}

export type LocalizedLandingText = {
  identity: {
    name: string;
    mission: string;
    welcome: string;
  };
  actions: Record<string, readonly [string, string?]>;
  hero: {
    title: string;
    mission: string;
    body: string;
  };
  mission: {
    eyebrow: string;
    title: string;
    body: string;
    pillars: Array<readonly [string, string]>;
  };
  service: {
    eyebrow: string;
    title: string;
    body: string;
    facts: string[];
  };
  schedule: {
    eyebrow: string;
    title: string;
    body: string;
  };
  people: {
    eyebrow: string;
    title: string;
    body: string;
  };
  events: {
    eyebrow: string;
    title: string;
    body: string;
    emptyText: string;
  };
  gallery: {
    eyebrow: string;
    title: string;
    body: string;
  };
  entrance: {
    eyebrow: string;
    title: string;
    body: string;
  };
  app: {
    title: string;
    body: string;
    previewItems: string[];
    highlights: Array<readonly [string, string]>;
  };
  contact: {
    eyebrow: string;
    title: string;
    body: string;
  };
};
