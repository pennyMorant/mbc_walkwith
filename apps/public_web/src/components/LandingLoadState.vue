<script setup lang="ts">
import LandingLoadBackdrop from "@/components/LandingLoadBackdrop.vue";

defineProps<{
  errorMessage: string;
  errorTitle: string;
  isLoading: boolean;
  loadingMessage: string;
  loadingTitle: string;
  retryLabel: string;
}>();

defineEmits<{
  retry: [];
}>();
</script>

<template>
  <div class="landing-load-state">
    <LandingLoadBackdrop />
    <section
      class="landing-load-content"
      :aria-busy="isLoading"
      aria-live="polite"
      :role="isLoading ? 'status' : 'alert'"
    >
      <img
        class="landing-load-mark"
        src="/mbc_web_logo.png"
        alt=""
        width="72"
        height="72"
      />

      <template v-if="isLoading">
        <h1>{{ loadingTitle }}</h1>
        <p>{{ loadingMessage }}</p>
        <div class="landing-load-progress" aria-hidden="true">
          <span />
        </div>
      </template>

      <template v-else>
        <h1>{{ errorTitle }}</h1>
        <p>{{ errorMessage }}</p>
        <v-btn
          class="landing-load-retry"
          color="primary"
          prepend-icon="mdi-refresh"
          size="large"
          variant="flat"
          @click="$emit('retry')"
        >
          {{ retryLabel }}
        </v-btn>
      </template>
    </section>
  </div>
</template>

<style scoped>
.landing-load-state {
  position: relative;
  display: grid;
  min-height: 100svh;
  place-items: center;
  overflow: hidden;
  padding: var(--mbc-space-2xl) var(--landing-gutter);
  background: var(--mbc-forest-background);
  color: var(--mbc-forest-text);
}

.landing-load-content {
  position: relative;
  z-index: 1;
  display: grid;
  justify-items: center;
  width: min(440px, 100%);
  text-align: center;
}

.landing-load-mark {
  width: 72px;
  height: 72px;
  margin-bottom: var(--mbc-space-xl);
  object-fit: contain;
}

.landing-load-content h1 {
  margin: 0;
  font-size: var(--mbc-public-heading);
  font-weight: 650;
  line-height: 1.15;
}

.landing-load-content p {
  max-width: 36ch;
  margin: var(--mbc-space-md) 0 0;
  color: var(--mbc-forest-text-2);
  font-size: var(--mbc-public-size-body);
  line-height: var(--mbc-public-leading-body);
}

.landing-load-progress {
  width: 160px;
  height: 4px;
  margin-top: var(--mbc-space-2xl);
  overflow: hidden;
  border-radius: var(--mbc-radius-full);
  background: var(--mbc-forest-surface-raised);
}

.landing-load-progress span {
  display: block;
  width: 40%;
  height: 100%;
  border-radius: inherit;
  background: var(--mbc-forest-gold);
  animation: landing-load-progress 1.2s var(--mbc-ease-standard) infinite;
}

.v-btn.landing-load-retry {
  margin-top: var(--mbc-space-2xl);
}

@keyframes landing-load-progress {
  from {
    transform: translateX(-100%);
  }
  to {
    transform: translateX(250%);
  }
}

@media (prefers-reduced-motion: reduce) {
  .landing-load-progress span {
    width: 100%;
    animation: none;
    opacity: 0.6;
  }
}
</style>
