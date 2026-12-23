<script setup lang="ts">
const open = defineModel<boolean>({ required: true });

const props = withDefaults(defineProps<{ desktopWidth?: number }>(), {
  desktopWidth: 560
});
</script>

<template>
  <v-navigation-drawer
    v-model="open"
    class="admin-responsive-drawer"
    color="surface"
    location="right"
    temporary
    :width="props.desktopWidth"
  >
    <slot />
  </v-navigation-drawer>
</template>

<style scoped>
.v-navigation-drawer.admin-responsive-drawer {
  max-width: 100vw;
  border-inline-start: 1px solid var(--admin-border-subtle);
}

.admin-responsive-drawer :deep(.v-navigation-drawer__content) {
  overscroll-behavior: contain;
  scrollbar-gutter: stable;
}
</style>
