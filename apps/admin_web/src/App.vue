<script setup lang="ts">
import { computed } from "vue";
import { useRoute } from "vue-router";

import AdminShell from "./layouts/AdminShell.vue";
import { useAdminTheme } from "./core/theme/use_admin_theme";

useAdminTheme();

const route = useRoute();
const usesAuthLayout = computed(() => route.meta.layout === "auth");
</script>

<template>
  <router-view v-if="usesAuthLayout" />
  <AdminShell v-else>
    <router-view v-slot="{ Component }">
      <transition name="admin-page" mode="out-in">
        <component :is="Component" />
      </transition>
    </router-view>
  </AdminShell>
</template>
