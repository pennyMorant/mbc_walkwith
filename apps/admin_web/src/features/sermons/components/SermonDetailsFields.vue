<script setup lang="ts">
import { useI18n } from "@/core/i18n/i18n";
import type { FormErrors } from "@/core/ui/use_form_check";

import SermonTopicsField from "./SermonTopicsField.vue";

type SermonDetails = {
  title: string;
  speaker: string;
  sermonDate: string;
  series: string;
  topics: string[];
  primaryReference: string;
  summary: string;
};

/** What a sermon is, for a new one and for one being edited. */
defineProps<{
  form: SermonDetails;
  errors: FormErrors<"title" | "speaker" | "sermonDate">;
  topicOptions: string[];
  topicsLoading: boolean;
}>();

const { t } = useI18n();
</script>

<template>
  <div>
    <v-text-field
      v-model="form.title"
      :label="`${t('sermonField.title')} *`"
      :error-messages="errors.title"
      density="comfortable"
      variant="outlined"
    />
    <v-row dense>
      <v-col cols="12" sm="6">
        <v-text-field
          v-model="form.speaker"
          :label="`${t('sermonField.speaker')} *`"
          :error-messages="errors.speaker"
          density="comfortable"
          variant="outlined"
        />
      </v-col>
      <v-col cols="12" sm="6">
        <v-text-field
          v-model="form.sermonDate"
          :label="`${t('sermonField.date')} *`"
          :error-messages="errors.sermonDate"
          type="date"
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
      <v-col cols="12" sm="6">
        <v-text-field
          v-model="form.series"
          :label="t('sermonField.series')"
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
      rows="3"
      auto-grow
      density="comfortable"
      variant="outlined"
    />
  </div>
</template>
