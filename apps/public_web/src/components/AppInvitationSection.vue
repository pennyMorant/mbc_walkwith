<script setup lang="ts">
import type {
  PublicLandingAction,
  PublicLandingAppSection
} from "@mbc/api-contracts";
import { motion } from "motion-v";

import { actionRel, actionTarget } from "@/core/actions";

defineProps<{
  actions: PublicLandingAction[];
  app: PublicLandingAppSection;
}>();

const editorialEase: [number, number, number, number] = [0.22, 1, 0.36, 1];
</script>

<template>
  <section id="app" class="section app-section">
    <motion.div
      class="phone-preview"
      :initial="{ opacity: 0, rotate: -1, y: 18 }"
      :whileInView="{ opacity: 1, rotate: 0, y: 0 }"
      :inViewOptions="{ once: true, margin: '-70px' }"
      :transition="{ duration: 0.58, ease: editorialEase }"
    >
      <div class="phone-shell">
        <div class="phone-header">{{ app.previewTitle }}</div>
        <div
          v-for="(item, index) in app.previewItems"
          :key="`${item}-${index}`"
          class="phone-card"
          :class="{ active: index === 0 }"
        >
          {{ item }}
        </div>
      </div>
    </motion.div>

    <div class="app-copy">
      <p class="eyebrow">{{ app.eyebrow }}</p>
      <h2>{{ app.title }}</h2>
      <p>{{ app.body }}</p>
      <div class="highlight-grid">
        <motion.div
          v-for="(item, index) in app.highlights"
          :key="`${item.title}-${index}`"
          class="highlight-item"
          :initial="{ opacity: 0, y: 16 }"
          :whileInView="{ opacity: 1, y: 0 }"
          :inViewOptions="{ once: true, margin: '-60px' }"
          :transition="{
            duration: 0.52,
            delay: Math.min(index, 4) * 0.045,
            ease: editorialEase
          }"
        >
          <h3>{{ item.title }}</h3>
          <p>{{ item.body }}</p>
        </motion.div>
      </div>
      <div v-if="actions.length" class="app-actions">
        <v-btn
          v-for="action in actions"
          :key="action.id"
          :href="action.href"
          :target="actionTarget(action)"
          :rel="actionRel(action)"
          color="primary"
        >
          {{ action.title }}
        </v-btn>
      </div>
    </div>
  </section>
</template>
