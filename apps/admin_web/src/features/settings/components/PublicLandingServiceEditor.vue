<script setup lang="ts">
import type { PublicLandingServiceSetting } from "@mbc/api-contracts";

import { useI18n } from "@/core/i18n/i18n";
import { createLandingItemId } from "../public_landing_editor";
import MediaImagePicker from "./MediaImagePicker.vue";
import PublicLandingSectionFields from "./PublicLandingSectionFields.vue";

const model = defineModel<PublicLandingServiceSetting>({ required: true });
const { t } = useI18n();

function addFact() {
  model.value.facts.push({
    id: createLandingItemId("service-fact"),
    label: "",
    iconName: "mdi-clock-outline",
    sort: 0
  });
}
</script>

<template>
  <PublicLandingSectionFields v-model="model" />
  <MediaImagePicker v-model="model.imageMediaId" :alt-text="model.title" />
  <section class="fact-list">
    <div class="editor-heading">
      <strong>{{ t("settings.landing.serviceFacts") }}</strong>
      <v-btn
        prepend-icon="mdi-plus"
        variant="outlined"
        @click="addFact"
      >
        {{ t("settings.landing.addFact") }}
      </v-btn>
    </div>
    <p class="text-caption text-medium-emphasis mb-3">
      {{ t("settings.landing.serviceFactsHint") }}
    </p>
    <v-alert v-if="model.facts.length === 0" type="warning" variant="tonal">
      {{ t("settings.landing.emptyFacts") }}
    </v-alert>
    <div
      v-for="(fact, index) in model.facts"
      :key="fact.id"
      class="item-panel"
    >
      <div class="item-toolbar">
        <strong>{{ fact.label || t("settings.landing.untitledItem") }}</strong>
        <v-btn
          icon="mdi-delete-outline"
          variant="text"
          size="small"
          class="text-medium-emphasis"
          :aria-label="t('settings.landing.removeItem')"
          :title="t('settings.landing.removeItem')"
          @click="model.facts.splice(index, 1)"
        />
      </div>
      <div class="fact-fields">
        <v-text-field
          v-model="fact.label"
          :label="t('settings.landing.factLabel')"
          variant="outlined"
          density="comfortable"
        />
        <v-text-field
          v-model="fact.iconName"
          :label="t('settings.landing.iconName')"
          variant="outlined"
          density="comfortable"
        />
        <v-text-field
          v-model.number="fact.sort"
          :label="t('common.sort')"
          type="number"
          min="0"
          variant="outlined"
          density="comfortable"
        />
      </div>
    </div>
  </section>
</template>

<style scoped>
.fact-list {
  margin-top: var(--mbc-space-lg);
}

.editor-heading,
.item-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--mbc-space-md);
}

.editor-heading,
.item-toolbar {
  margin-bottom: var(--mbc-space-md);
}

.item-panel {
  padding: var(--mbc-space-lg) 0;
  border-top: 1px solid var(--mbc-line);
}

.fact-fields {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 140px;
  gap: var(--mbc-space-md);
}

@media (max-width: 720px) {
  .fact-fields {
    grid-template-columns: 1fr;
    gap: 0;
  }
}
.editor-heading strong { font-size: var(--mbc-size-section); line-height: var(--mbc-leading-section); font-weight: var(--mbc-weight-section); }
.item-toolbar strong { font-size: var(--mbc-size-table); line-height: var(--mbc-leading-table); font-weight: 500; }
</style>
