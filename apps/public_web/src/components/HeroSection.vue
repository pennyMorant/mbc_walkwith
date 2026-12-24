<script setup lang="ts">
import type {
  PublicLandingAction,
  PublicLandingHero,
  PublicLandingIdentity
} from "@mbc/api-contracts";
import { motion } from "motion-v";
import { computed } from "vue";

import HeroVisitDetails from "@/components/HeroVisitDetails.vue";
import { actionRel, actionTarget } from "@/core/actions";
import { hasVisitDetails, type LandingVisit } from "@/core/landing_sections";
import { splitMissionPhrases } from "@/core/mission_phrases";

const props = defineProps<{
  actions: PublicLandingAction[];
  hero: PublicLandingHero;
  identity: PublicLandingIdentity;
  kicker: string;
  visit: LandingVisit;
  visitLabels: { group: string; times: string; address: string; contact: string };
}>();

const editorialEase: [number, number, number, number] = [0.22, 1, 0.36, 1];
const missionPhrases = computed(() => splitMissionPhrases(props.hero.mission));
const showVisit = computed(() => hasVisitDetails(props.visit));

const heroStyle = computed(() => ({
  "--hero-image": props.hero.imageUrl.trim()
    ? `url("${props.hero.imageUrl}")`
    : "none"
}));
</script>

<template>
  <section id="top" class="hero-section" :style="heroStyle">
    <div class="hero-light-field" aria-hidden="true" />
    <div class="hero-overlay" />
    <div class="hero-content">
      <motion.div
        class="hero-symbol"
        :initial="{ opacity: 0, y: -10, scale: 0.96 }"
        :animate="{ opacity: 1, y: 0, scale: 1 }"
        :transition="{ duration: 0.56, ease: editorialEase }"
        aria-hidden="true"
      >
        <img :src="identity.logoUrl" alt="" />
      </motion.div>

      <motion.div
        v-if="kicker"
        class="hero-kicker"
        :initial="{ opacity: 0, y: 12 }"
        :animate="{ opacity: 1, y: 0 }"
        :transition="{ duration: 0.48, delay: 0.05, ease: editorialEase }"
      >
        {{ kicker }}
      </motion.div>

      <motion.h1
        :initial="{ opacity: 0, y: 18 }"
        :animate="{ opacity: 1, y: 0 }"
        :transition="{ duration: 0.58, delay: 0.1, ease: editorialEase }"
      >
        {{ hero.title }}
      </motion.h1>

      <p class="mission-line">{{ hero.mission }}</p>

      <motion.div
        v-if="missionPhrases.length"
        class="hero-mission-declaration"
        :initial="{ opacity: 0, y: 14 }"
        :animate="{ opacity: 1, y: 0 }"
        :transition="{ duration: 0.54, delay: 0.16, ease: editorialEase }"
        aria-hidden="true"
      >
        <span v-for="phrase in missionPhrases" :key="phrase">{{ phrase }}</span>
      </motion.div>

      <motion.p
        v-if="hero.body.trim()"
        class="hero-copy"
        :initial="{ opacity: 0, y: 14 }"
        :animate="{ opacity: 1, y: 0 }"
        :transition="{ duration: 0.54, delay: 0.22, ease: editorialEase }"
      >
        {{ hero.body }}
      </motion.p>

      <motion.div
        v-if="actions.length"
        class="hero-actions"
        :initial="{ opacity: 0, y: 14 }"
        :animate="{ opacity: 1, y: 0 }"
        :transition="{ duration: 0.5, delay: 0.26, ease: editorialEase }"
      >
        <v-btn
          v-for="(action, index) in actions"
          :key="action.id"
          :href="action.href"
          :target="actionTarget(action)"
          :rel="actionRel(action)"
          size="large"
          :prepend-icon="action.iconName"
          :variant="index === 0 ? 'flat' : 'outlined'"
          :color="index === 0 ? 'primary' : 'white'"
        >
          {{ action.title }}
        </v-btn>
      </motion.div>
    </div>

    <motion.div
      v-if="showVisit"
      class="hero-visit-frame"
      :initial="{ opacity: 0, y: 16 }"
      :animate="{ opacity: 1, y: 0 }"
      :transition="{ duration: 0.54, delay: 0.3, ease: editorialEase }"
    >
      <HeroVisitDetails :visit="visit" :labels="visitLabels" />
    </motion.div>
  </section>
</template>
