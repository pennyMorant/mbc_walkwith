<script setup lang="ts">
import type { PublicLandingMissionSection } from "@mbc/api-contracts";

import LandingSectionHeading from "@/components/LandingSectionHeading.vue";
import { vReveal } from "@/core/scroll_reveal";

defineProps<{
  mission: PublicLandingMissionSection;
}>();
</script>

<template>
  <section id="mission" class="landing-section mission-section">
    <div class="landing-column">
      <LandingSectionHeading
        v-reveal
        :eyebrow="mission.eyebrow"
        :title="mission.title"
        :body="mission.body"
      />

      <div class="landing-cards landing-cards--three">
        <article
          v-for="(pillar, index) in mission.pillars"
          :key="`${pillar.title}-${index}`"
          v-reveal="index"
          class="landing-card mission-card"
        >
          <span class="landing-card__icon" aria-hidden="true">
            <v-icon :icon="pillar.iconName" size="20" />
          </span>
          <h3 class="landing-card__title">{{ pillar.title }}</h3>
          <p v-if="pillar.body" class="landing-card__body">{{ pillar.body }}</p>
        </article>
      </div>
    </div>
  </section>
</template>
