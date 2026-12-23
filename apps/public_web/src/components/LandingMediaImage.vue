<script setup lang="ts">
import { ref, watch } from "vue";

const props = withDefaults(
  defineProps<{
    alt: string;
    fallbackIcon?: string;
    loading?: "eager" | "lazy";
    src: string | null;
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
    <v-icon :icon="fallbackIcon" size="42" />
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
  transition: opacity 280ms cubic-bezier(0.22, 1, 0.36, 1);
}

.landing-media-image.is-loaded {
  opacity: 1;
}

@media (prefers-reduced-motion: reduce) {
  .landing-media-image {
    opacity: 1;
    transition: none;
  }
}

.landing-media-fallback {
  display: grid;
  place-items: center;
  background:
    radial-gradient(circle at 50% 28%, rgba(246, 223, 159, 0.14), transparent 44%),
    rgba(49, 95, 69, 0.24);
  color: rgba(246, 223, 159, 0.78);
}
</style>
