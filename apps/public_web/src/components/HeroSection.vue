<script setup lang="ts">
import type {
  PublicLandingHero,
  PublicLandingIdentity
} from "@mbc/api-contracts";
import { motion } from "motion-v";
import { computed } from "vue";

import { actionRel, actionTarget } from "@/core/actions";
import { splitMissionPhrases } from "@/core/mission_phrases";

const props = defineProps<{
  hero: PublicLandingHero;
  identity: PublicLandingIdentity;
}>();

const editorialEase: [number, number, number, number] = [0.22, 1, 0.36, 1];
const missionPhrases = computed(() => splitMissionPhrases(props.hero.mission));

const heroStyle = computed(() => ({
  "--hero-image": props.hero.imageUrl.trim()
    ? `url("${props.hero.imageUrl}")`
    : "none"
}));
</script>

<template>
  <section id="top" class="hero-section" :style="heroStyle">
    <div class="hero-light-field" aria-hidden="true">
      <span class="hero-cross" />
      <span class="hero-bible-glow" />
    </div>
    <div class="hero-overlay" />
    <div class="hero-content">
      <motion.div
        class="hero-symbol"
        :initial="{ opacity: 0, y: -10, scale: 0.96 }"
        :animate="{ opacity: 1, y: 0, scale: 1 }"
        :transition="{ duration: 0.56, ease: editorialEase }"
        aria-hidden="true"
      >
        <span class="hero-symbol-cross" />
        <img :src="identity.logoUrl" alt="" />
        <span class="hero-symbol-bible">
          <i />
          <i />
        </span>
      </motion.div>

      <motion.div
        class="hero-kicker"
        :initial="{ opacity: 0, y: 12 }"
        :animate="{ opacity: 1, y: 0 }"
        :transition="{ duration: 0.48, delay: 0.05, ease: editorialEase }"
      >
        {{ hero.kicker }}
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
        <motion.span
          v-for="(phrase, index) in missionPhrases"
          :key="phrase"
          :initial="{ opacity: 0, y: 14 }"
          :animate="{ opacity: 1, y: 0 }"
          :transition="{
            duration: 0.5,
            delay: 0.2 + Math.min(index, 4) * 0.045,
            ease: editorialEase
          }"
        >
          {{ phrase }}
        </motion.span>
      </motion.div>

      <motion.p
        class="hero-copy"
        :initial="{ opacity: 0, y: 14 }"
        :animate="{ opacity: 1, y: 0 }"
        :transition="{ duration: 0.54, delay: 0.22, ease: editorialEase }"
      >
        {{ hero.body }}
      </motion.p>

      <motion.div
        class="hero-actions"
        :initial="{ opacity: 0, y: 14 }"
        :animate="{ opacity: 1, y: 0 }"
        :transition="{ duration: 0.5, delay: 0.28, ease: editorialEase }"
      >
        <v-btn
          v-for="(action, index) in hero.primaryActions"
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
      class="hero-quick-actions"
      :initial="{ opacity: 0, y: 16 }"
      :animate="{ opacity: 1, y: 0 }"
      :transition="{ duration: 0.52, delay: 0.34, ease: editorialEase }"
    >
      <a
        v-for="action in hero.quickActions"
        :key="action.id"
        class="quick-action"
        :href="action.href"
        :target="actionTarget(action)"
        :rel="actionRel(action)"
      >
        <v-icon :icon="action.iconName" />
        <span>
          <strong>{{ action.title }}</strong>
          <small>{{ action.subtitle }}</small>
        </span>
      </a>
    </motion.div>
  </section>
</template>
