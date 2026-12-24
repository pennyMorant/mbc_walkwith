<script setup lang="ts">
// The eye inside a password field's end: it shows or hides the typed text.
// The parent owns the state, so fields that belong together reveal together.
defineProps<{ label: string; disabled?: boolean }>();
const visible = defineModel<boolean>({ required: true });
</script>

<template>
  <button
    type="button"
    class="admin-password-reveal"
    :aria-label="label"
    :title="label"
    :aria-pressed="visible ? 'true' : 'false'"
    :disabled="disabled"
    @click="visible = !visible"
  >
    <v-icon :icon="visible ? 'mdi-eye-off-outline' : 'mdi-eye-outline'" />
  </button>
</template>

<style scoped>
.admin-password-reveal {
  display: grid;
  width: 32px;
  height: 32px;
  margin-inline-end: -6px;
  place-items: center;
  border: 0;
  border-radius: var(--mbc-radius-sm);
  color: var(--mbc-text-2);
  background: transparent;
  cursor: pointer;
}

.admin-password-reveal:hover:not(:disabled) {
  color: var(--mbc-text);
  background: var(--mbc-surface-hover);
}

.admin-password-reveal:disabled {
  cursor: default;
  opacity: 0.5;
}

.admin-password-reveal:focus-visible {
  outline: 2px solid var(--mbc-accent);
  outline-offset: 0;
}
</style>
