<script setup lang="ts">
import type {
  PublicLandingAction,
  PublicLandingAppSection
} from "@mbc/api-contracts";

import LandingSectionHeading from "@/components/LandingSectionHeading.vue";
import { actionRel, actionTarget } from "@/core/actions";
import { vReveal } from "@/core/scroll_reveal";

// The App section is the church's own words and the store links it set; it
// shows no imitation screens. `planLanding` renders it only with a link.
defineProps<{
  actions: PublicLandingAction[];
  app: PublicLandingAppSection;
}>();
</script>

<template>
  <section id="app" class="landing-section app-section">
    <div class="landing-column app-section__layout">
      <div v-reveal class="app-section__copy">
        <LandingSectionHeading :eyebrow="app.eyebrow" :title="app.title" :body="app.body" />
        <div class="app-section__actions">
          <v-btn
            v-for="(action, index) in actions"
            :key="action.id"
            :href="action.href"
            :target="actionTarget(action)"
            :rel="actionRel(action)"
            :prepend-icon="action.iconName"
            color="primary"
            size="large"
            :variant="index === 0 ? 'flat' : 'outlined'"
          >
            {{ action.title }}
          </v-btn>
        </div>
      </div>

      <ul v-if="app.highlights.length" class="app-section__highlights">
        <li
          v-for="(item, index) in app.highlights"
          :key="`${item.title}-${index}`"
          v-reveal="index"
          class="app-highlight"
        >
          <v-icon class="app-highlight__icon" :icon="item.iconName" size="20" aria-hidden="true" />
          <div>
            <h3 class="app-highlight__title">{{ item.title }}</h3>
            <p v-if="item.body" class="app-highlight__body">{{ item.body }}</p>
          </div>
        </li>
      </ul>
    </div>
  </section>
</template>
