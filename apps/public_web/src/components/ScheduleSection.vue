<script setup lang="ts">
import type { PublicLandingScheduleSection } from "@mbc/api-contracts";
import { motion } from "motion-v";

import LandingSectionHeading from "@/components/LandingSectionHeading.vue";

defineProps<{
  schedule: PublicLandingScheduleSection;
}>();

const editorialEase: [number, number, number, number] = [0.22, 1, 0.36, 1];
</script>

<template>
  <section v-if="schedule.items.length" id="schedule" class="section schedule-section">
    <LandingSectionHeading
      :eyebrow="schedule.eyebrow"
      :title="schedule.title"
      :body="schedule.body"
      narrow
    />

    <div class="schedule-grid">
      <motion.article
        v-for="(item, index) in schedule.items"
        :key="item.id"
        class="schedule-card"
        :initial="{ opacity: 0, y: 18 }"
        :whileInView="{ opacity: 1, y: 0 }"
        :inViewOptions="{ once: true, margin: '-60px' }"
        :transition="{
          duration: 0.52,
          delay: Math.min(index, 4) * 0.045,
          ease: editorialEase
        }"
      >
        <div class="schedule-icon"><v-icon :icon="item.iconName" /></div>
        <div>
          <h3>{{ item.title }}</h3>
          <p class="schedule-time">{{ item.dayLabel }} · {{ item.timeLabel }}</p>
          <p v-if="item.location" class="schedule-location">{{ item.location }}</p>
          <p v-if="item.detail" class="schedule-detail">{{ item.detail }}</p>
        </div>
      </motion.article>
    </div>
  </section>
</template>
