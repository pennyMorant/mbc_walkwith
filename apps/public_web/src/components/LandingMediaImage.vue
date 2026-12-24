<script setup lang="ts">
import { ref, watch } from "vue";

// A published church image. `width` and `height` give the browser its shape
// before it loads, so the page does not shift; the frame around it sets the
// displayed ratio and the image covers it.
const props = withDefaults(
  defineProps<{
    alt: string;
    fallbackIcon?: string;
    height: number;
    loading?: "eager" | "lazy";
    src: string | null;
    width: number;
  }>(),
  {
    fallbackIcon: "mdi-image-outline",
    loading: "lazy"
  }
);

const failed = ref(false);
const loaded = ref(false);

watch(
  () => props.src,
  () => {
    failed.value = false;
    loaded.value = false;
  }
);
</script>

<template>
  <img
    v-if="src && !failed"
    :class="['landing-media-image', { 'is-loaded': loaded }]"
    :src="src"
    :alt="alt"
    :width="width"
    :height="height"
    :loading="loading"
    decoding="async"
    @load="loaded = true"
    @error="failed = true"
  />
  <div
    v-else
    class="landing-media-fallback"
    :role="alt ? 'img' : undefined"
    :aria-label="alt || undefined"
  >
    <v-icon :icon="fallbackIcon" size="40" aria-hidden="true" />
  </div>
</template>

<style scoped>
.landing-media-image,
.landing-media-fallback {
  width: 100%;
  height: 100%;
}

.landing-media-image {
  display: block;
  object-fit: cover;
  opacity: 0;
  transition: opacity var(--mbc-duration-base) var(--mbc-ease-standard);
}

.landing-media-image.is-loaded {
  opacity: 1;
}

.landing-media-fallback {
  display: grid;
  place-items: center;
  background: var(--mbc-cream-surface-warm);
  color: var(--mbc-cream-text-3);
}

@media (prefers-reduced-motion: reduce), print {
  .landing-media-image {
    opacity: 1;
    transition: none;
  }
}
</style>
