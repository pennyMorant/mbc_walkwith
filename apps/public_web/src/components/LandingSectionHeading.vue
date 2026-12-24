<script setup lang="ts">
// A section's label (sentence case, in the page language, as the church
// wrote it), its title and one line of introduction.
withDefaults(
  defineProps<{
    eyebrow: string;
    title: string;
    body?: string;
  }>(),
  { body: "" }
);
</script>

<template>
  <div class="section-heading">
    <p v-if="eyebrow.trim()" class="section-label">{{ eyebrow }}</p>
    <h2 class="section-title">{{ title }}</h2>
    <p v-if="body?.trim()" class="section-intro">{{ body }}</p>
  </div>
</template>
