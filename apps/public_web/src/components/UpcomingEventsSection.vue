<script setup lang="ts">
import type {
  PublicLandingEvent,
  PublicLandingEventsSection,
  SupportedLocale
} from "@mbc/api-contracts";
import { motion } from "motion-v";

import LandingMediaImage from "@/components/LandingMediaImage.vue";
import LandingSectionHeading from "@/components/LandingSectionHeading.vue";

const props = defineProps<{
  events: PublicLandingEventsSection;
  locale: SupportedLocale;
  timeZone: string;
}>();

const editorialEase: [number, number, number, number] = [0.22, 1, 0.36, 1];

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
</script>

<template>
  <section v-if="events.items.length" id="events" class="section events-section">
    <LandingSectionHeading
      :eyebrow="events.eyebrow"
      :title="events.title"
      :body="events.body"
    />

    <div class="events-grid">
      <motion.article
        v-for="(event, index) in events.items"
        :key="event.id"
        class="event-card"
        :initial="{ opacity: 0, y: 18 }"
        :whileInView="{ opacity: 1, y: 0 }"
        :inViewOptions="{ once: true, margin: '-70px' }"
        :transition="{
          duration: 0.54,
          delay: Math.min(index, 4) * 0.045,
          ease: editorialEase
        }"
      >
        <div v-if="event.imageUrl" class="event-image">
          <LandingMediaImage
            :src="event.imageUrl"
            :alt="event.title"
            fallback-icon="mdi-calendar-image-outline"
          />
        </div>
        <div class="event-copy">
          <p v-if="eventDate(event)" class="event-date">{{ eventDate(event) }}</p>
          <h3>{{ event.title }}</h3>
          <p v-if="event.summary" class="event-summary">{{ event.summary }}</p>
          <v-btn
            v-if="event.ctaUrl && event.ctaLabel"
            :href="event.ctaUrl"
            target="_blank"
            rel="noopener noreferrer"
            variant="tonal"
            color="primary"
          >
            {{ event.ctaLabel }}
          </v-btn>
        </div>
      </motion.article>
    </div>
  </section>
</template>
