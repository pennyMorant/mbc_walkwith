<script setup lang="ts">
import type { AppSetting } from "@mbc/api-contracts";
import { computed } from "vue";

import { useI18n } from "@/core/i18n/i18n";
import AdminDrawerHeader from "@/core/ui/AdminDrawerHeader.vue";
import AdminResponsiveDrawer from "@/core/ui/AdminResponsiveDrawer.vue";

import PublicLandingStructuredEditor from "./PublicLandingStructuredEditor.vue";

type SettingEditorType = "boolean" | "number" | "select" | "string" | "json" | "landing";

const open = defineModel<boolean>({ required: true });
const valueText = defineModel<string>("valueText", { required: true });
const valueBoolean = defineModel<boolean>("valueBoolean", { required: true });
const valueNumber = defineModel<number | null>("valueNumber", { required: true });
const structuredValue = defineModel<unknown>("structuredValue", { required: true });

const props = defineProps<{
  setting: AppSetting | null;
  editorType: SettingEditorType;
  selectItems: Array<{ title: string; value: string }>;
  canUpdate: boolean;
  savePending: boolean;
  errorMessage: string;
  updatedAt: string;
  settingTitle: (setting: AppSetting) => string;
  settingDescription: (setting: AppSetting) => string;
  categoryTitle: (category: string) => string;
}>();

defineEmits<{ save: [] }>();
const { t } = useI18n();
const drawerProxy = computed({
  get: () => open.value,
  set: (value: boolean) => {
    if (value || !props.savePending) {
      open.value = value;
    }
  }
});
</script>

<template>
  <AdminResponsiveDrawer v-model="drawerProxy" :desktop-width="560">
    <v-form v-if="setting" class="settings-editor" :disabled="savePending" @submit.prevent="$emit('save')">
      <div class="settings-editor__body pa-4 pa-sm-5">
        <AdminDrawerHeader
          :title="settingTitle(setting)"
          :subtitle="settingDescription(setting)"
          :close-label="t('common.close')"
          :close-disabled="savePending"
          @close="drawerProxy = false"
        />

        <div class="settings-editor__meta">
          <v-chip size="small" variant="tonal">{{ categoryTitle(setting.category) }}</v-chip>
          <span>{{ t("common.internalKey") }}: <code>{{ setting.key }}</code></span>
        </div>

        <!-- Inert while saving: a landing value also has buttons and pickers. -->
        <div class="settings-editor__fields" :inert="savePending">
          <v-switch
            v-if="editorType === 'boolean'"
            v-model="valueBoolean"
            :label="valueBoolean ? t('settings.featureOn') : t('settings.featureOff')"
            color="primary"
            inset
          />
          <v-select
            v-else-if="editorType === 'select'"
            v-model="valueText"
            :items="selectItems"
            :label="t('settings.value')"
            density="comfortable"
            variant="outlined"
          />
          <v-text-field
            v-else-if="editorType === 'number'"
            v-model.number="valueNumber"
            :label="t('settings.value')"
            type="number"
            density="comfortable"
            variant="outlined"
          />
          <v-text-field
            v-else-if="editorType === 'string'"
            v-model="valueText"
            :label="t('settings.value')"
            density="comfortable"
            variant="outlined"
          />
          <PublicLandingStructuredEditor
            v-else-if="editorType === 'landing'"
            v-model="structuredValue"
            :setting-key="setting.key"
          />
          <v-textarea
            v-else
            v-model="valueText"
            :label="t('settings.jsonAdvanced')"
            rows="10"
            density="comfortable"
            variant="outlined"
          />
        </div>

        <div class="settings-editor__updated">
          {{ t("settings.lastUpdated") }}: {{ updatedAt }}
        </div>
        <v-alert v-if="errorMessage" type="error" variant="tonal" class="mt-4">
          {{ errorMessage }}
        </v-alert>
      </div>

      <div class="admin-drawer-footer settings-editor__footer px-4 px-sm-5 pb-4">
        <v-btn
          variant="text"
          :disabled="savePending"
          @click="drawerProxy = false"
        >
          {{ t("common.cancel") }}
        </v-btn>
        <v-btn type="submit" color="primary" :disabled="!canUpdate" :loading="savePending">
          {{ t("common.save") }}
        </v-btn>
      </div>
    </v-form>
  </AdminResponsiveDrawer>
</template>

<style scoped>
/* The drawer fills its height: the value scrolls, Cancel and Save stay in
   the footer at the bottom. */
.settings-editor {
  display: flex;
  min-height: 100%;
  flex-direction: column;
}

.settings-editor__body {
  flex: 1 1 auto;
}

.settings-editor__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--mbc-space-sm) var(--mbc-space-md);
  margin-top: var(--mbc-space-lg);
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-caption);
  line-height: var(--mbc-leading-caption);
}

.settings-editor__meta code {
  font-size: inherit;
  overflow-wrap: anywhere;
}

.settings-editor__fields {
  margin-top: var(--mbc-space-xl);
}

.settings-editor__updated {
  margin-top: var(--mbc-space-lg);
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-caption);
  line-height: var(--mbc-leading-caption);
}

.settings-editor__footer {
  display: flex;
  justify-content: flex-end;
  gap: var(--mbc-space-sm);
}
</style>
