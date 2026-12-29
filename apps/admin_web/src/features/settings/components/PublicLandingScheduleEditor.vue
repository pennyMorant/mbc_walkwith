<script setup lang="ts">
import type { PublicLandingScheduleSection } from "@mbc/api-contracts";

import { useI18n } from "@/core/i18n/i18n";
import { createLandingItemId } from "../public_landing_editor";
import PublicLandingSectionFields from "./PublicLandingSectionFields.vue";

const model = defineModel<PublicLandingScheduleSection>({ required: true });
const { t } = useI18n();

function addItem() {
  model.value.items.push({
    id: createLandingItemId("schedule"),
    title: "",
    dayLabel: "",
    timeLabel: "",
    location: "",
    detail: "",
    iconName: "mdi-calendar-heart",
    sort: 0
  });
}
</script>

<template>
  <PublicLandingSectionFields v-model="model" />
  <div class="editor-heading">
    <strong>{{ t("settings.landing.scheduleItems") }}</strong>
    <v-btn
      prepend-icon="mdi-plus"
      variant="outlined"
      @click="addItem"
    >
      {{ t("settings.landing.addSchedule") }}
    </v-btn>
  </div>
  <v-alert v-if="model.items.length === 0" type="info" variant="tonal">
    {{ t("settings.landing.emptySchedule") }}
  </v-alert>
  <div v-for="(item, index) in model.items" :key="item.id" class="item-panel">
    <div class="item-toolbar">
      <strong>{{ item.title || t("settings.landing.untitledItem") }}</strong>
      <v-btn
        icon="mdi-delete-outline"
        variant="text"
        size="small"
        class="text-medium-emphasis"
        :aria-label="t('settings.landing.removeItem')"
        :title="t('settings.landing.removeItem')"
        @click="model.items.splice(index, 1)"
      />
    </div>
    <v-text-field v-model="item.title" :label="t('settings.landing.name')" variant="outlined" density="comfortable" />
    <div class="two-columns">
      <v-text-field v-model="item.dayLabel" :label="t('settings.landing.day')" variant="outlined" density="comfortable" />
      <v-text-field v-model="item.timeLabel" :label="t('settings.landing.time')" variant="outlined" density="comfortable" />
    </div>
    <v-text-field v-model="item.location" :label="t('settings.landing.location')" variant="outlined" density="comfortable" />
    <v-text-field
      v-model.number="item.sort"
      :label="t('common.sort')"
      type="number"
      min="0"
      variant="outlined"
      density="comfortable"
    />
    <v-textarea v-model="item.detail" :label="t('settings.landing.detail')" variant="outlined" density="comfortable" rows="2" auto-grow />
  </div>
</template>

<style scoped>
.editor-heading,
.item-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--mbc-space-md);
}
.editor-heading { margin: var(--mbc-space-sm) 0 var(--mbc-space-lg); }
.item-panel { padding: var(--mbc-space-lg) 0; border-top: 1px solid var(--mbc-line); }
.item-toolbar { margin-bottom: var(--mbc-space-md); }
.two-columns { display: grid; grid-template-columns: 1fr 1fr; gap: var(--mbc-space-md); }
@media (max-width: 600px) { .two-columns { grid-template-columns: 1fr; gap: 0; } }
.editor-heading strong { font-size: var(--mbc-size-section); line-height: var(--mbc-leading-section); font-weight: var(--mbc-weight-section); }
.item-toolbar strong { font-size: var(--mbc-size-table); line-height: var(--mbc-leading-table); font-weight: 500; }
</style>
