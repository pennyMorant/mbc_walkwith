<script setup lang="ts">
import type { PublicLandingServiceSection } from "@mbc/api-contracts";
import { computed } from "vue";

import LandingMediaImage from "@/components/LandingMediaImage.vue";
import LandingSectionHeading from "@/components/LandingSectionHeading.vue";
import { vReveal } from "@/core/scroll_reveal";

// The first-visit section: the welcome and the church's own photo. The
// service time is on the visit bar and in the footer, not repeated here.
const props = defineProps<{
  service: PublicLandingServiceSection;
}>();

const imageUrl = computed(() => props.service.imageUrl.trim());
</script>

<template>
  <section id="service" class="landing-section service-section">
    <div
      class="landing-column service-section__layout"
      :class="{ 'service-section__layout--photo': imageUrl }"
    >
      <div v-reveal class="service-section__copy">
        <LandingSectionHeading
          :eyebrow="service.eyebrow"
          :title="service.title"
          :body="service.body"
        />
      </div>
      <div v-if="imageUrl" v-reveal="1" class="service-section__photo">
        <LandingMediaImage
          :src="imageUrl"
          :alt="service.title"
          :width="960"
          :height="720"
          fallback-icon="mdi-church-outline"
        />
      </div>
    </div>
  </section>
</template>
