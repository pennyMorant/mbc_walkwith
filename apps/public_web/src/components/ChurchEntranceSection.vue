<script setup lang="ts">
import type {
  PublicLandingAction,
  PublicLandingEntranceSection
} from "@mbc/api-contracts";
import { motion } from "motion-v";

import { actionRel, actionTarget } from "@/core/actions";
import LandingSectionHeading from "@/components/LandingSectionHeading.vue";

defineProps<{
  actions: PublicLandingAction[];
  entrance: PublicLandingEntranceSection;
}>();

const editorialEase: [number, number, number, number] = [0.22, 1, 0.36, 1];
</script>

<template>
  <section id="new" class="section entrance-section">
    <LandingSectionHeading
      :eyebrow="entrance.eyebrow"
      :title="entrance.title"
      :body="entrance.body"
      narrow
    />

    <div class="entrance-grid">
      <motion.a
        v-for="(action, index) in actions"
        :key="action.id"
        class="entrance-card"
        :href="action.href"
        :target="actionTarget(action)"
        :rel="actionRel(action)"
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
          <v-icon :icon="action.iconName" />
        </div>
        <h3>{{ action.title }}</h3>
        <p>{{ action.subtitle }}</p>
      </motion.a>
    </div>
  </section>
</template>
