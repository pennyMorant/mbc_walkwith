<script setup lang="ts">
import type {
  PublicLandingEvent,
  PublicLandingEventsSection,
  SupportedLocale
} from "@mbc/api-contracts";
import { computed } from "vue";

import LandingMediaImage from "@/components/LandingMediaImage.vue";
import LandingSectionHeading from "@/components/LandingSectionHeading.vue";
import { vReveal } from "@/core/scroll_reveal";

const props = defineProps<{
  events: PublicLandingEventsSection;
  locale: SupportedLocale;
  timeZone: string;
}>();

const dateLocales: Record<SupportedLocale, string> = {
  en: "en-US",
  es: "es-US",
  "zh-Hans": "zh-CN",
  "zh-Hant": "zh-TW"
};

function eventDate(event: PublicLandingEvent) {
  if (!event.startsAt) return "";
  return new Intl.DateTimeFormat(dateLocales[props.locale], {
    month: "short",
    day: "numeric",
    weekday: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: props.timeZone
  }).format(new Date(event.startsAt));
}

// An event without a photo shows its day instead of an empty frame.
function eventDay(event: PublicLandingEvent) {
  if (!event.startsAt) return null;
  const date = new Date(event.startsAt);
  const part = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(dateLocales[props.locale], {
      ...options,
      timeZone: props.timeZone
    }).format(date);
  // Each part on its own, so zh reads 28 / 12月 · 周一, not a bare 12.
  return {
    day: part({ day: "numeric" }).replace(/\D/g, ""),
    month: part({ month: "short" }),
    weekday: part({ weekday: "short" })
  };
}

const eventDays = computed(
  () => new Map(props.events.items.map((event) => [event.id, eventDay(event)]))
);
</script>

<template>
  <section id="events" class="landing-section events-section">
    <div class="landing-column">
      <LandingSectionHeading
        v-reveal
        :eyebrow="events.eyebrow"
        :title="events.title"
        :body="events.body"
      />

      <div class="landing-cards">
        <article
          v-for="(event, index) in events.items"
          :key="event.id"
          v-reveal="index"
          class="landing-card event-card"
        >
          <div v-if="event.imageUrl" class="event-card__image">
            <LandingMediaImage
              :src="event.imageUrl"
              :alt="event.title"
              :width="960"
              :height="540"
              fallback-icon="mdi-calendar-image-outline"
            />
          </div>
          <div
            v-else-if="eventDays.get(event.id)"
            class="event-card__day"
            aria-hidden="true"
          >
            <span class="event-card__day-number">{{ eventDays.get(event.id)!.day }}</span>
            <span class="event-card__day-label">
              {{ eventDays.get(event.id)!.month }} · {{ eventDays.get(event.id)!.weekday }}
            </span>
          </div>
          <div class="event-card__copy">
            <p v-if="eventDate(event)" class="event-card__date">
              <time :datetime="event.startsAt ?? undefined">{{ eventDate(event) }}</time>
            </p>
            <h3 class="landing-card__title">{{ event.title }}</h3>
            <p v-if="event.summary" class="landing-card__body">{{ event.summary }}</p>
            <a
              v-if="event.ctaUrl && event.ctaLabel"
              class="landing-text-link"
              :href="event.ctaUrl"
              target="_blank"
              rel="noopener noreferrer"
            >
              <span>{{ event.ctaLabel }}</span>
              <v-icon icon="mdi-arrow-top-right" size="18" aria-hidden="true" />
            </a>
          </div>
        </article>
      </div>
    </div>
  </section>
</template>
