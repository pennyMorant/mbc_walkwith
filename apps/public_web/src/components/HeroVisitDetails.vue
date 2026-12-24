<script setup lang="ts">
import { actionRel, actionTarget } from "@/core/actions";
import type { LandingVisit } from "@/core/landing_sections";

// The visit bar on the bottom edge of the first screen: a small label over
// each fact. Each item shows only when its fact is set; the hero leaves the
// bar out when none is.
defineProps<{
  visit: LandingVisit;
  labels: { group: string; times: string; address: string; contact: string };
}>();
</script>

<template>
  <section id="visit" class="visit-bar" :aria-label="labels.group">
    <dl class="visit-bar__items landing-column">
      <div v-if="visit.times.length" class="visit-item">
        <dt class="visit-item__label">{{ labels.times }}</dt>
        <dd class="visit-item__values">
          <span
            v-for="fact in visit.times"
            :key="fact.id"
            class="visit-item__value visit-item__value--time"
          >
            {{ fact.label }}
          </span>
        </dd>
      </div>

      <div v-if="visit.address || visit.directions" class="visit-item">
        <dt class="visit-item__label">{{ labels.address }}</dt>
        <dd class="visit-item__values">
          <a
            v-if="visit.directions"
            class="visit-item__link"
            :href="visit.directions.href"
            :target="actionTarget(visit.directions)"
            :rel="actionRel(visit.directions)"
          >
            <span v-if="visit.address" class="visually-hidden">
              {{ visit.directions.title }}:
            </span>
            <span>{{ visit.address || visit.directions.title }}</span>
            <v-icon icon="mdi-arrow-top-right" size="20" aria-hidden="true" />
          </a>
          <span v-else class="visit-item__value">{{ visit.address }}</span>
        </dd>
      </div>

      <div v-if="visit.contacts.length" class="visit-item">
        <dt class="visit-item__label">{{ labels.contact }}</dt>
        <dd class="visit-item__values">
          <a
            v-for="link in visit.contacts"
            :key="link.id"
            class="visit-item__link"
            :href="link.href"
          >
            <span v-if="link.subtitle" class="visually-hidden">{{ link.subtitle }}:</span>
            <span>{{ link.title }}</span>
          </a>
        </dd>
      </div>
    </dl>
  </section>
</template>
