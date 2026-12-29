<script setup lang="ts">
import { formatApiErrorMessage } from "@/core/api/api_errors";
import { useI18n } from "@/core/i18n/i18n";
import AdminDrawerHeader from "@/core/ui/AdminDrawerHeader.vue";
import AdminResponsiveDrawer from "@/core/ui/AdminResponsiveDrawer.vue";
import AdminSection from "@/core/ui/AdminSection.vue";
import type { FormErrors } from "@/core/ui/use_form_check";
import SermonDetailsFields from "./SermonDetailsFields.vue";
import SermonFileDrop from "./SermonFileDrop.vue";
import SermonTextFields from "./SermonTextFields.vue";

type ManualSermonForm = {
  title: string;
  speaker: string;
  sermonDate: string;
  series: string;
  topics: string[];
  primaryReference: string;
  summary: string;
  transcriptText: string;
  transcriptSource: string;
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
const audioFile = defineModel<File | null>("audioFile", { required: true });
const coverFile = defineModel<File | null>("coverFile", { required: true });

const emit = defineEmits<{
  importManuscriptFile: [file: File | null];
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
        <SermonFileDrop
          v-model:audio="audioFile"
          v-model:cover="coverFile"
          :text-name="form.transcriptSource === 'manual' ? '' : form.transcriptSource"
          :disabled="loading"
          @text="emit('importManuscriptFile', $event)"
        />

        <AdminSection
          class="mt-6"
          :level="3"
          :title="t('sermonPage.create.groupDetails')"
        >
          <SermonDetailsFields
            :form="form"
            :errors="errors"
            :topic-options="topicOptions"
            :topics-loading="topicsLoading"
          />
        </AdminSection>
        <SermonTextFields
          class="mt-6 mb-3"
          :form="form"
          :import-pending="importPending"
          :import-error="importError"
          @import-file="emit('importManuscriptFile', $event)"
        />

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
