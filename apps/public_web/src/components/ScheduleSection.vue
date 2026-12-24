<script setup lang="ts">
import type { PublicLandingScheduleSection } from "@mbc/api-contracts";

import LandingSectionHeading from "@/components/LandingSectionHeading.vue";
import { vReveal } from "@/core/scroll_reveal";

defineProps<{
  schedule: PublicLandingScheduleSection;
}>();
</script>

<template>
  <section id="schedule" class="landing-section schedule-section">
    <div class="landing-column">
      <LandingSectionHeading
        v-reveal
        :eyebrow="schedule.eyebrow"
        :title="schedule.title"
        :body="schedule.body"
      />

      <ul v-reveal class="schedule-list">
        <li v-for="item in schedule.items" :key="item.id" class="schedule-row">
          <p class="schedule-row__when">
            <span class="schedule-row__day">{{ item.dayLabel }}</span>
            <span class="schedule-row__time">{{ item.timeLabel }}</span>
          </p>
          <div class="schedule-row__what">
            <h3 class="schedule-row__title">
              <v-icon :icon="item.iconName" size="20" aria-hidden="true" />
              <span>{{ item.title }}</span>
            </h3>
            <p v-if="item.location" class="schedule-row__meta">
              <v-icon icon="mdi-map-marker-outline" size="18" aria-hidden="true" />
              <span>{{ item.location }}</span>
            </p>
            <p v-if="item.detail" class="schedule-row__detail">{{ item.detail }}</p>
          </div>
        </li>
      </ul>
    </div>
  </section>
</template>
