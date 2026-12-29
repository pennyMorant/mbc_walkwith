<script setup lang="ts">
import { useI18n } from "@/core/i18n/i18n";

const { t } = useI18n();
</script>

<template>
  <!-- A calm centred notice: a quiet mark, the title, what happened and what
       to do next. -->
  <div class="access-denied-page">
    <section class="access-denied">
      <v-icon class="access-denied__mark" icon="mdi-shield-lock-outline" size="32" />
      <h1 class="access-denied__title">{{ t("auth.accessDeniedTitle") }}</h1>
      <p class="access-denied__message">{{ t("auth.accessDeniedMessage") }}</p>
      <p class="access-denied__help">
        {{ t("auth.accessDeniedHelp") }}
      </p>
    </section>
  </div>
</template>

<style scoped>
.access-denied-page {
  display: flex;
  min-height: calc(100vh - 128px);
  align-items: center;
  justify-content: center;
  padding: var(--mbc-space-xl);
}

.access-denied {
  display: flex;
  max-width: 480px;
  flex-direction: column;
  align-items: center;
  text-align: center;
}

.access-denied__mark {
  color: var(--mbc-text-3);
}

.access-denied__title {
  margin: var(--mbc-space-lg) 0 0;
  font-size: var(--mbc-size-title);
  line-height: var(--mbc-leading-title);
  font-weight: var(--mbc-weight-title);
}

.access-denied__message {
  margin: var(--mbc-space-sm) 0 0;
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-body);
  line-height: var(--mbc-leading-body);
}

.access-denied__help {
  margin: var(--mbc-space-md) 0 0;
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-caption);
  line-height: var(--mbc-leading-caption);
}
</style>
