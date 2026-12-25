<script setup lang="ts">
import { formatApiErrorMessage } from "@/core/api/api_errors";
import { useI18n } from "@/core/i18n/i18n";
import AdminDrawerHeader from "@/core/ui/AdminDrawerHeader.vue";
import AdminResponsiveDrawer from "@/core/ui/AdminResponsiveDrawer.vue";
import AdminSection from "@/core/ui/AdminSection.vue";
import type { FormErrors } from "@/core/ui/use_form_check";
import SermonTopicsField from "./SermonTopicsField.vue";

type ManualSermonForm = {
  title: string;
  speaker: string;
  sermonDate: string;
  series: string;
  topics: string[];
  primaryReference: string;
  summary: string;
  transcriptText: string;
  reviewMarkdown: string;
};

defineProps<{
  form: ManualSermonForm;
  errors: FormErrors<"title" | "speaker" | "sermonDate">;
  loading: boolean;
  error: unknown;
  importPending: boolean;
  importError: unknown;
  topicOptions: string[];
  topicsLoading: boolean;
}>();

// Closing keeps what was typed; Cancel clears it.
const open = defineModel<boolean>("open", { required: true });
const manuscriptFile = defineModel<File | File[] | null>("manuscriptFile", {
  required: true
});

const emit = defineEmits<{
  importManuscriptFile: [value: File | File[] | null];
  cancel: [];
  submit: [];
}>();

const { t } = useI18n();
</script>

<template>
  <AdminResponsiveDrawer v-model="open" :desktop-width="560">
    <div class="sermon-create pa-6 pb-0">
      <AdminDrawerHeader
        :title="t('sermonPage.create.title')"
        :subtitle="t('sermonPage.create.subtitle')"
        :close-label="t('common.close')"
        @close="open = false"
      />

      <v-form class="mt-6" :disabled="loading" @submit.prevent="emit('submit')">
        <AdminSection :level="3" :title="t('sermonPage.create.groupDetails')">
          <v-text-field
            v-model="form.title"
            :label="t('sermonField.title')"
            :error-messages="errors.title"
            density="comfortable"
            variant="outlined"
          />
          <v-row dense>
            <v-col cols="12" sm="6">
              <v-text-field
                v-model="form.speaker"
                :label="t('sermonField.speaker')"
                :error-messages="errors.speaker"
                density="comfortable"
                variant="outlined"
              />
            </v-col>
            <v-col cols="12" sm="6">
              <v-text-field
                v-model="form.sermonDate"
                :label="t('sermonField.date')"
                :error-messages="errors.sermonDate"
                type="date"
                density="comfortable"
                variant="outlined"
              />
            </v-col>
            <v-col cols="12" sm="6">
              <v-text-field
                v-model="form.series"
                :label="t('sermonField.series')"
                density="comfortable"
                variant="outlined"
              />
            </v-col>
            <v-col cols="12" sm="6">
              <v-text-field
                v-model="form.primaryReference"
                :label="t('sermonField.primaryScripture')"
                density="comfortable"
                variant="outlined"
              />
            </v-col>
          </v-row>
          <SermonTopicsField
            v-model="form.topics"
            :items="topicOptions"
            :loading="topicsLoading"
          />
          <v-textarea
            v-model="form.summary"
            :label="t('sermonField.summary')"
            rows="2"
            density="comfortable"
            variant="outlined"
          />
        </AdminSection>

        <AdminSection :level="3" :title="t('sermonPage.create.groupManuscript')">
          <v-file-input
            v-model="manuscriptFile"
            accept=".txt,.md,text/plain,text/markdown"
            :label="t('sermonField.uploadManuscript')"
            density="comfortable"
            variant="outlined"
            prepend-icon="mdi-file-document-outline"
            :loading="importPending"
            :disabled="loading"
            @update:model-value="emit('importManuscriptFile', $event)"
          />
          <v-alert v-if="importError" type="error" variant="tonal" class="mb-3">
            {{ formatApiErrorMessage(importError, t) }}
          </v-alert>
          <v-textarea
            v-model="form.transcriptText"
            :label="t('sermonField.manuscript')"
            rows="6"
            density="comfortable"
            variant="outlined"
          />
          <v-textarea
            v-model="form.reviewMarkdown"
            :label="t('sermonField.reviewNotes')"
            rows="3"
            density="comfortable"
            variant="outlined"
          />
        </AdminSection>

        <v-alert v-if="error" type="error" variant="tonal" class="mb-3">
          {{ formatApiErrorMessage(error, t) }}
        </v-alert>

        <div class="admin-drawer-footer sermon-create__footer">
          <v-btn variant="text" @click="emit('cancel')">
            {{ t("common.cancel") }}
          </v-btn>
          <v-btn
            type="submit"
            color="primary"
            :loading="loading"
            :disabled="loading || importPending"
          >
            {{ t("sermonPage.create.submit") }}
          </v-btn>
        </div>
      </v-form>
    </div>
  </AdminResponsiveDrawer>
</template>

<style scoped>
/* Cancel and Create stay at the drawer's foot, edge to edge. */
.sermon-create__footer {
  display: flex;
  justify-content: flex-end;
  gap: var(--mbc-space-sm);
  margin-inline: calc(-1 * var(--mbc-space-xl));
  padding: var(--mbc-space-md) var(--mbc-space-xl) var(--mbc-space-xl);
}
</style>
