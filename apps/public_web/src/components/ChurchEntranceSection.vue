<script setup lang="ts">
import type {
  PublicLandingAction,
  PublicLandingEntranceSection
} from "@mbc/api-contracts";

import LandingSectionHeading from "@/components/LandingSectionHeading.vue";
import { actionRel, actionTarget } from "@/core/actions";
import { vReveal } from "@/core/scroll_reveal";

defineProps<{
  actions: PublicLandingAction[];
  entrance: PublicLandingEntranceSection;
}>();
</script>

<template>
  <section id="new" class="landing-section entrance-section">
    <div class="landing-column">
      <LandingSectionHeading
        v-reveal
        :eyebrow="entrance.eyebrow"
        :title="entrance.title"
        :body="entrance.body"
      />

      <div class="landing-cards">
        <a
          v-for="(action, index) in actions"
          :key="action.id"
          v-reveal="index"
          class="landing-card entrance-card"
          :href="action.href"
          :target="actionTarget(action)"
          :rel="actionRel(action)"
        >
          <span class="landing-card__icon" aria-hidden="true">
            <v-icon :icon="action.iconName" size="20" />
          </span>
          <span class="entrance-card__copy">
            <span class="landing-card__title">{{ action.title }}</span>
            <span v-if="action.subtitle" class="landing-card__body">{{ action.subtitle }}</span>
          </span>
          <v-icon
            class="entrance-card__arrow"
            :icon="action.kind === 'anchor' ? 'mdi-arrow-right' : 'mdi-arrow-top-right'"
            size="20"
            aria-hidden="true"
          />
        </a>
      </div>
    </div>
  </section>
</template>
