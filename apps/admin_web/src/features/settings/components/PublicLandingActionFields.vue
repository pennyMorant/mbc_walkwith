<script setup lang="ts">
import type {
  PublicLandingActionSetting,
  PublicLandingActionTarget,
  PublicLandingSettingActionKind
} from "@mbc/api-contracts";

import { useI18n } from "@/core/i18n/i18n";

const model = defineModel<PublicLandingActionSetting>({ required: true });
const { t } = useI18n();
// Map, phone and email links come from the church profile settings.
const kinds: PublicLandingSettingActionKind[] = ["anchor", "external_link"];
const targets: PublicLandingActionTarget[] = ["same_tab", "new_tab"];
</script>

<template>
  <div class="two-columns">
    <v-text-field
      v-model="model.title"
      :label="t('settings.landing.actionTitle')"
      variant="outlined"
      density="comfortable"
    />
    <v-text-field
      v-model="model.subtitle"
      :label="t('settings.landing.actionSubtitle')"
      variant="outlined"
      density="comfortable"
    />
  </div>
  <v-text-field
    v-model="model.href"
    :label="t('settings.landing.actionHref')"
    variant="outlined"
    density="comfortable"
  />
  <div class="action-options">
    <v-select
      v-model="model.kind"
      :items="
        kinds.map((value) => ({
          title: t(`settings.landing.actionKind.${value}`),
          value
        }))
      "
      :label="t('settings.landing.actionKind')"
      variant="outlined"
      density="comfortable"
    />
    <v-select
      v-model="model.target"
      :items="
        targets.map((value) => ({
          title: t(`settings.landing.actionTarget.${value}`),
          value
        }))
      "
      :label="t('settings.landing.actionTarget')"
      variant="outlined"
      density="comfortable"
    />
    <v-text-field
      v-model="model.iconName"
      :label="t('settings.landing.iconName')"
      variant="outlined"
      density="comfortable"
    />
    <v-text-field
      v-model.number="model.sort"
      :label="t('common.sort')"
      type="number"
      min="0"
      variant="outlined"
      density="comfortable"
    />
  </div>
</template>

<style scoped>
.two-columns,
.action-options {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--mbc-space-md);
}

@media (max-width: 600px) {
  .two-columns,
  .action-options {
    grid-template-columns: 1fr;
    gap: 0;
  }
}
</style>
