<script setup lang="ts">
import type { PublicLandingMissionSection } from "@mbc/api-contracts";
import { motion } from "motion-v";

import LandingSectionHeading from "@/components/LandingSectionHeading.vue";

defineProps<{
  mission: PublicLandingMissionSection;
}>();

const editorialEase: [number, number, number, number] = [0.22, 1, 0.36, 1];
</script>

<template>
  <section id="mission" class="section mission-section">
    <LandingSectionHeading
      :eyebrow="mission.eyebrow"
      :title="mission.title"
      :body="mission.body"
    />

    <div class="mission-grid">
      <motion.article
        v-for="(pillar, index) in mission.pillars"
        :key="`${pillar.title}-${index}`"
        class="mission-card"
        :initial="{ opacity: 0, y: 18 }"
        :whileInView="{ opacity: 1, y: 0 }"
        :inViewOptions="{ once: true, margin: '-70px' }"
        :transition="{
          duration: 0.54,
          delay: Math.min(index, 4) * 0.045,
          ease: editorialEase
        }"
      >
        <div class="icon-box">
          <v-icon :icon="pillar.iconName" />
        </div>
        <h3>{{ pillar.title }}</h3>
        <p>{{ pillar.body }}</p>
      </motion.article>
    </div>
  </section>
</template>
