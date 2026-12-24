<script setup lang="ts">
import type { PublicLandingAction, PublicLandingHero } from "@mbc/api-contracts";
import { motion } from "motion-v";
import { computed } from "vue";

import HeroVisitDetails from "@/components/HeroVisitDetails.vue";
import { actionRel, actionTarget } from "@/core/actions";
import { hasVisitDetails, type LandingVisit } from "@/core/landing_sections";
import { splitMissionPhrases } from "@/core/mission_phrases";

const props = defineProps<{
  actions: PublicLandingAction[];
  hero: PublicLandingHero;
  kicker: string;
  serviceTimes: { href: string; label: string } | null;
  visit: LandingVisit;
  visitLabels: { group: string; times: string; address: string; contact: string };
}>();

// The first screen settles in well under a second and never blocks a click.
const ease: [number, number, number, number] = [0.22, 1, 0.36, 1];
const rise = (delay: number) => ({
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.5, delay, ease }
});

const missionPhrases = computed(() => splitMissionPhrases(props.hero.mission));
const primaryAction = computed(() => props.actions[0] ?? null);
const quietActions = computed(() => props.actions.slice(1));
const imageUrl = computed(() => props.hero.imageUrl.trim());
const showVisit = computed(() => hasVisitDetails(props.visit));
</script>

<template>
  <section
    id="top"
    class="hero"
    :class="{ 'hero--image': imageUrl, 'hero--compact': !imageUrl && !showVisit }"
  >
    <img
      v-if="imageUrl"
      class="hero__image"
      :src="imageUrl"
      alt=""
      width="1600"
      height="900"
      decoding="async"
      fetchpriority="high"
    />

    <div class="hero__body landing-column">
      <motion.p v-if="kicker" class="hero__kicker" v-bind="rise(0)">
        {{ kicker }}
      </motion.p>

      <motion.h1 class="hero__title" v-bind="rise(0.04)">
        {{ hero.title }}
      </motion.h1>

      <p v-if="hero.mission.trim()" class="visually-hidden">{{ hero.mission }}</p>
      <motion.ol
        v-if="missionPhrases.length"
        class="hero__phrases"
        aria-hidden="true"
        v-bind="rise(0.1)"
      >
        <li v-for="(phrase, index) in missionPhrases" :key="phrase">
          <span class="hero__phrase-index">{{ String(index + 1).padStart(2, "0") }}</span>
          <span>{{ phrase }}</span>
        </li>
      </motion.ol>

      <motion.p v-if="hero.body.trim()" class="hero__intro" v-bind="rise(0.14)">
        {{ hero.body }}
      </motion.p>

      <motion.div
        v-if="primaryAction || quietActions.length || serviceTimes"
        class="hero__actions"
        v-bind="rise(0.18)"
      >
        <v-btn
          v-if="primaryAction"
          class="hero__primary"
          :href="primaryAction.href"
          :target="actionTarget(primaryAction)"
          :rel="actionRel(primaryAction)"
          color="primary"
          size="large"
          variant="flat"
        >
          {{ primaryAction.title }}
        </v-btn>
        <a
          v-if="serviceTimes"
          class="hero__link"
          :href="serviceTimes.href"
        >
          <span>{{ serviceTimes.label }}</span>
          <v-icon icon="mdi-arrow-down" size="18" aria-hidden="true" />
        </a>
        <a
          v-for="action in quietActions"
          :key="action.id"
          class="hero__link"
          :href="action.href"
          :target="actionTarget(action)"
          :rel="actionRel(action)"
        >
          <span>{{ action.title }}</span>
          <v-icon
            :icon="action.kind === 'anchor' ? 'mdi-arrow-down' : 'mdi-arrow-top-right'"
            size="18"
            aria-hidden="true"
          />
        </a>
      </motion.div>
    </div>

    <HeroVisitDetails v-if="showVisit" :visit="visit" :labels="visitLabels" />
  </section>
</template>
