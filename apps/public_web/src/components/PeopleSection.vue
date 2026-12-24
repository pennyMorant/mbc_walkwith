<script setup lang="ts">
import type { PublicLandingPeopleSection } from "@mbc/api-contracts";
import { computed } from "vue";

import LandingMediaImage from "@/components/LandingMediaImage.vue";
import LandingSectionHeading from "@/components/LandingSectionHeading.vue";
import { vReveal } from "@/core/scroll_reveal";

const props = defineProps<{
  people: PublicLandingPeopleSection;
}>();

// Portraits only when the church published some; otherwise the cards are
// typographic rather than a row of empty frames.
const hasPortraits = computed(() =>
  props.people.items.some((person) => person.imageUrl.trim())
);
</script>

<template>
  <section id="people" class="landing-section people-section">
    <div class="landing-column">
      <LandingSectionHeading
        v-reveal
        :eyebrow="people.eyebrow"
        :title="people.title"
        :body="people.body"
      />

      <div class="landing-cards landing-cards--people">
        <article
          v-for="(person, index) in people.items"
          :key="person.id"
          v-reveal="index"
          class="landing-card person-card"
        >
          <div v-if="hasPortraits" class="person-card__photo">
            <LandingMediaImage
              :src="person.imageUrl.trim() || null"
              :alt="person.name"
              :width="640"
              :height="800"
              fallback-icon="mdi-account-outline"
            />
          </div>
          <div class="person-card__copy">
            <p class="person-card__role">{{ person.role }}</p>
            <h3 class="landing-card__title">{{ person.name }}</h3>
            <p v-if="person.summary" class="landing-card__body">{{ person.summary }}</p>
          </div>
        </article>
      </div>
    </div>
  </section>
</template>
