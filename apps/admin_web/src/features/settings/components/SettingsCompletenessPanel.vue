<script setup lang="ts">
import type { AppSetting, SettingCompletenessItem } from "@mbc/api-contracts";
import { computed } from "vue";

import { useI18n } from "@/core/i18n/i18n";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import AdminPanelHeader from "@/core/ui/AdminPanelHeader.vue";
import AdminRetryAlert from "@/core/ui/AdminRetryAlert.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";

import {
  completenessIcon,
  completenessItemAction,
  completenessItemLabel,
  completenessProgress,
  completenessRowHint,
  completenessRowTitle,
  completenessSurfaceLabels,
  completenessTone,
  missingCompletenessRows
} from "../settings_completeness_presenters";

const props = defineProps<{
  items: SettingCompletenessItem[];
  pending: boolean;
  errorMessage: string;
  disabled: boolean;
}>();

defineEmits<{ open: [setting: AppSetting]; retry: [] }>();

const { t } = useI18n();
const missingRows = computed(() => missingCompletenessRows(props.items));
const progressLabel = computed(() => completenessProgress(props.items, t));
</script>

<template>
  <v-card class="settings-completeness mt-6">
    <AdminPanelHeader
      class="px-4 pt-4"
      :title="t('settings.completeness.title')"
      :subtitle="t('settings.completeness.subtitle')"
    >
      <template v-if="items.length" #actions>
        <AdminStatusBadge :label="progressLabel" :tone="completenessTone(items)" />
      </template>
    </AdminPanelHeader>

    <AdminRetryAlert
      class="mx-4 mt-4"
      :message="errorMessage"
      :retry-label="t('common.refresh')"
      type="warning"
      button-color="warning"
      density="compact"
      @retry="$emit('retry')"
    />

    <AdminDataState
      :pending="pending && !items.length && !errorMessage"
      error-message=""
      :empty="false"
      empty-title=""
    >
      <div
        v-if="items.length && !missingRows.length"
        class="settings-completeness__done"
      >
        <v-icon icon="mdi-check-circle-outline" size="18" />
        <span>{{ t("settings.completeness.done") }}</span>
      </div>

      <ul v-else-if="missingRows.length" class="settings-completeness__list">
        <li
          v-for="row in missingRows"
          :key="row.check"
          class="settings-completeness__item"
        >
          <v-icon
            class="settings-completeness__icon"
            :icon="completenessIcon(row.check)"
            size="18"
          />
          <div class="settings-completeness__copy">
            <div class="settings-completeness__heading">
              <span class="settings-completeness__title">
                {{ completenessRowTitle(row, t) }}
              </span>
              <v-chip
                v-for="surface in completenessSurfaceLabels(row, t)"
                :key="surface"
                size="x-small"
                variant="tonal"
              >
                {{ surface }}
              </v-chip>
            </div>
            <div class="settings-completeness__hint">
              {{ completenessRowHint(row, t) }}
            </div>
          </div>
          <div class="settings-completeness__actions">
            <v-btn
              v-for="item in row.missing"
              :key="item.setting.key"
              variant="outlined"
              size="small"
              :aria-label="completenessItemLabel(item, t)"
              :disabled="disabled"
              @click="$emit('open', item.setting)"
            >
              {{ completenessItemAction(item, t) }}
            </v-btn>
          </div>
        </li>
      </ul>
    </AdminDataState>
  </v-card>
</template>

<style scoped>
/* One hairline row per missing fact: its mark, what is missing and where it
   shows, then the buttons that open each setting at the row end. */
.settings-completeness__list {
  margin: var(--mbc-space-lg) 0 0;
  padding: 0;
  list-style: none;
  border-top: 1px solid var(--mbc-line);
}

.settings-completeness__item {
  display: grid;
  grid-template-columns: 18px minmax(0, 1fr) auto;
  align-items: center;
  gap: var(--mbc-space-md);
  min-height: 48px;
  padding: var(--mbc-space-md) var(--mbc-space-lg);
}

.settings-completeness__item + .settings-completeness__item {
  border-top: 1px solid var(--mbc-line);
}

.settings-completeness__icon {
  color: var(--mbc-warning);
}

.settings-completeness__copy {
  display: grid;
  min-width: 0;
  gap: 2px;
}

.settings-completeness__heading {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--mbc-space-xs) var(--mbc-space-sm);
}

.settings-completeness__title {
  font-size: var(--mbc-size-table);
  line-height: var(--mbc-leading-table);
  font-weight: 500;
}

.settings-completeness__hint {
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-caption);
  line-height: var(--mbc-leading-caption);
}

.settings-completeness__actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: var(--mbc-space-sm);
}

.settings-completeness__done {
  display: flex;
  align-items: center;
  gap: var(--mbc-space-sm);
  padding: var(--mbc-space-md) var(--mbc-space-lg) var(--mbc-space-lg);
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-table);
}

.settings-completeness__done .v-icon {
  color: var(--mbc-success);
}

@media (max-width: 959px) {
  .settings-completeness__item {
    grid-template-columns: 18px minmax(0, 1fr);
    align-items: start;
  }

  .settings-completeness__actions {
    grid-column: 2;
    justify-content: flex-start;
  }
}
</style>
