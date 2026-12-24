<script setup lang="ts">
import { actionRel, actionTarget } from "@/core/actions";
import type { LandingVisit } from "@/core/landing_sections";

defineProps<{
  visit: LandingVisit;
  labels: { group: string; times: string; address: string; contact: string };
}>();
</script>

<template>
  <div class="hero-visit" role="group" :aria-label="labels.group">
    <div v-if="visit.times.length" class="hero-visit__item">
      <v-icon class="hero-visit__icon" icon="mdi-clock-outline" />
      <div class="hero-visit__copy">
        <p class="hero-visit__label">{{ labels.times }}</p>
        <p v-for="fact in visit.times" :key="fact.id" class="hero-visit__value">
          {{ fact.label }}
        </p>
      </div>
    </div>

    <div v-if="visit.address || visit.directions" class="hero-visit__item">
      <v-icon class="hero-visit__icon" icon="mdi-map-marker-outline" />
      <div class="hero-visit__copy">
        <p class="hero-visit__label">{{ labels.address }}</p>
        <p v-if="visit.address" class="hero-visit__value">{{ visit.address }}</p>
        <a
          v-if="visit.directions"
          class="hero-visit__link"
          :href="visit.directions.href"
          :target="actionTarget(visit.directions)"
          :rel="actionRel(visit.directions)"
        >
          <span>{{ visit.directions.title }}</span>
          <v-icon icon="mdi-arrow-top-right" size="16" />
        </a>
      </div>
    </div>

    <div v-if="visit.contacts.length" class="hero-visit__item">
      <v-icon class="hero-visit__icon" icon="mdi-message-text-outline" />
      <div class="hero-visit__copy">
        <p class="hero-visit__label">{{ labels.contact }}</p>
        <a
          v-for="link in visit.contacts"
          :key="link.id"
          class="hero-visit__link"
          :href="link.href"
          :aria-label="link.subtitle ? `${link.subtitle} ${link.title}` : link.title"
        >
          <v-icon :icon="link.iconName" size="16" />
          <span>{{ link.title }}</span>
        </a>
      </div>
    </div>
  </div>
</template>
