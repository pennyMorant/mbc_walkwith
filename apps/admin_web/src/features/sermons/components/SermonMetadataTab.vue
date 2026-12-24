<script setup lang="ts">
import { useI18n } from "@/core/i18n/i18n";
import SermonTopicsField from "./SermonTopicsField.vue";

type SermonEditForm = {
  title: string;
  speaker: string;
  sermonDate: string;
  series: string;
  topics: string[];
  primaryReference: string;
  summary: string;
};

defineProps<{
  editForm: SermonEditForm;
  topicOptions: string[];
  topicsLoading: boolean;
}>();

const { t } = useI18n();
</script>

<template>
  <div>
    <v-text-field
      v-model="editForm.title"
      :label="t('sermonField.title')"
      density="comfortable"
      variant="outlined"
    />
    <v-text-field
      v-model="editForm.speaker"
      :label="t('sermonField.speaker')"
      density="comfortable"
      variant="outlined"
    />
    <v-text-field
      v-model="editForm.sermonDate"
      :label="t('sermonField.date')"
      type="date"
      density="comfortable"
      variant="outlined"
    />
    <v-text-field
      v-model="editForm.series"
      :label="t('sermonField.series')"
      density="comfortable"
      variant="outlined"
    />
    <SermonTopicsField
      v-model="editForm.topics"
      :items="topicOptions"
      :loading="topicsLoading"
    />
    <v-text-field
      v-model="editForm.primaryReference"
      :label="t('sermonField.primaryScripture')"
      density="comfortable"
      variant="outlined"
    />
    <v-textarea
      v-model="editForm.summary"
      :label="t('sermonField.summary')"
      rows="4"
      density="comfortable"
      variant="outlined"
    />
  </div>
</template>
