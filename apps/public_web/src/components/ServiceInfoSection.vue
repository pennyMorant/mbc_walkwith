<script setup lang="ts">
import type { PublicLandingServiceSection } from "@mbc/api-contracts";
import { motion } from "motion-v";

import LandingMediaImage from "@/components/LandingMediaImage.vue";

defineProps<{
  service: PublicLandingServiceSection;
}>();

const editorialEase: [number, number, number, number] = [0.22, 1, 0.36, 1];
</script>

<template>
  <section
    id="service"
    class="section service-section"
    :class="{ 'service-section--text-only': !service.imageUrl.trim() }"
  >
    <motion.div
      v-if="service.imageUrl.trim()"
      class="service-photo"
      :initial="{ opacity: 0, scale: 0.985 }"
      :whileInView="{ opacity: 1, scale: 1 }"
      :inViewOptions="{ once: true, margin: '-70px' }"
      :transition="{ duration: 0.58, ease: editorialEase }"
    >
      <LandingMediaImage
        :src="service.imageUrl"
        :alt="service.title"
        fallback-icon="mdi-church-outline"
      />
    </motion.div>

    <motion.div
      class="service-panel"
      :initial="{ opacity: 0, y: 18 }"
      :whileInView="{ opacity: 1, y: 0 }"
      :inViewOptions="{ once: true, margin: '-70px' }"
      :transition="{ duration: 0.54, delay: 0.05, ease: editorialEase }"
    >
      <p v-if="service.eyebrow" class="eyebrow">{{ service.eyebrow }}</p>
      <h2 v-if="service.title">{{ service.title }}</h2>
      <p v-if="service.body">{{ service.body }}</p>
    </motion.div>
  </section>
</template>
