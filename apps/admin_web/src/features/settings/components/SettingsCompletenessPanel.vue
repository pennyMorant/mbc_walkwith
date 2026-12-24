<script setup lang="ts">
import type { AppSetting, SettingCompletenessItem } from "@mbc/api-contracts";
import { computed } from "vue";

import { useI18n } from "@/core/i18n/i18n";
import AdminPanelHeader from "@/core/ui/AdminPanelHeader.vue";
import AdminRetryAlert from "@/core/ui/AdminRetryAlert.vue";

import {
  completenessIcon,
  completenessItemAction,
  completenessItemLabel,
  completenessProgress,
  completenessRowHint,
  completenessRowTitle,
  completenessSurfaceLabels,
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
  <v-card class="mt-6 settings-completeness">
    <div class="pa-4 pa-sm-5">
      <AdminPanelHeader
        :title="t('settings.completeness.title')"
        :subtitle="t('settings.completeness.subtitle')"
      >
        <template v-if="items.length" #actions>
          <v-chip
            :color="missingRows.length ? 'warning' : 'success'"
            variant="tonal"
            size="small"
          >
            {{ progressLabel }}
          </v-chip>
        </template>
      </AdminPanelHeader>

      <AdminRetryAlert
        class="mt-4"
        :message="errorMessage"
        :retry-label="t('common.refresh')"
        type="warning"
        button-color="warning"
        density="compact"
        @retry="$emit('retry')"
      />

      <v-skeleton-loader
        v-if="pending && !items.length && !errorMessage"
        class="mt-2"
        type="list-item-two-line, list-item-two-line"
      />

      <div
        v-else-if="items.length && !missingRows.length"
        class="settings-completeness__done mt-4"
      >
        <v-icon icon="mdi-check-circle-outline" color="success" />
        <span>{{ t("settings.completeness.done") }}</span>
      </div>

      <ul v-else-if="missingRows.length" class="settings-completeness__list mt-4">
        <li
          v-for="row in missingRows"
          :key="row.check"
          class="settings-completeness__item"
        >
          <v-icon
            class="settings-completeness__icon"
            :icon="completenessIcon(row.check)"
            color="warning"
            size="20"
          />
          <div class="settings-completeness__copy">
            <div class="settings-completeness__heading">
              <span class="font-weight-bold">
                {{ completenessRowTitle(row, t) }}
              </span>
              <span class="settings-completeness__surfaces">
                <v-chip
                  v-for="surface in completenessSurfaceLabels(row, t)"
                  :key="surface"
                  size="x-small"
                  variant="outlined"
                >
                  {{ surface }}
                </v-chip>
              </span>
            </div>
            <div class="text-body-2 text-medium-emphasis">
              {{ completenessRowHint(row, t) }}
            </div>
            <div class="settings-completeness__actions">
              <v-btn
                v-for="item in row.missing"
                :key="item.setting.key"
                color="primary"
                variant="tonal"
                size="small"
                :aria-label="completenessItemLabel(item, t)"
                :disabled="disabled"
                @click="$emit('open', item.setting)"
              >
                {{ completenessItemAction(item, t) }}
              </v-btn>
            </div>
          </div>
        </li>
      </ul>
    </div>
  </v-card>
</template>

<style scoped>
.settings-completeness__list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 420px), 1fr));
  gap: 12px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.settings-completeness__item {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 12px;
  padding: 14px 16px;
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  border-radius: 12px;
}

.settings-completeness__icon {
  margin-top: 2px;
}

.settings-completeness__copy {
  display: grid;
  min-width: 0;
  gap: 4px;
}

.settings-completeness__heading {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
}

.settings-completeness__surfaces {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 4px;
}

.settings-completeness__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 6px;
}

.settings-completeness__done {
  display: flex;
  align-items: center;
  gap: 8px;
}
</style>
