<script setup lang="ts">
import { lifePostTypeSchema, type LifePostType } from "@mbc/api-contracts";
import { computed, ref, watch } from "vue";

import { useI18n } from "@/core/i18n/i18n";
import type { FormErrors } from "@/core/ui/use_form_check";
import {
  lifePostAudiences,
  type LifePostEditorForm,
  type LifePostSaveField
} from "../life_post_editor_models";
import { lifeLabel, lifeLabelItems } from "../life_post_presenters";
import LifeEventRegistrationSettings from "./LifeEventRegistrationSettings.vue";
import LifePostMarkdownEditor from "./LifePostMarkdownEditor.vue";

/** What a post says and who it is for; what is rarely needed is under More. */
const form = defineModel<LifePostEditorForm>({ required: true });
const props = defineProps<{
  lifePostIcons: string[];
  sortOptions: Array<{ title: string; value: number }>;
  imagePreviewUrl: string | null;
  imageUploadPending: boolean;
  imageUploadErrorMessage: string;
  errors: FormErrors<LifePostSaveField>;
}>();
defineEmits<{
  uploadImage: [files: File | File[] | null];
  clearImage: [];
}>();

const { t } = useI18n();
const commonTypes: readonly LifePostType[] = ["announcement", "weekly_bulletin", "event"];
const otherTypes = lifePostTypeSchema.options.filter(
  (type) => !commonTypes.includes(type)
);
const kind = computed({
  get: () => (commonTypes.includes(form.value.type) ? form.value.type : "other"),
  set: (value: LifePostType | "other") => {
    form.value.type = value === "other" ? otherTypes[0]! : value;
  }
});
const isEvent = computed(() => form.value.type === "event");
const more = ref<string[]>([]);
// What is missing must not hide in a closed part.
watch(
  () =>
    props.errors.ctaLabel.length +
    props.errors.ctaUrl.length +
    (isEvent.value ? 0 : props.errors.endsAt.length),
  (count) => {
    if (count > 0) more.value = ["more"];
  }
);
</script>

<template>
  <div>
    <v-btn-toggle v-model="kind" class="mb-5" density="comfortable" mandatory variant="outlined" :aria-label="t('lifeField.type')">
      <v-btn v-for="type in commonTypes" :key="type" :value="type">
        {{ lifeLabel(t, "type", type) }}
      </v-btn>
      <v-btn value="other">{{ t("life.otherType") }}</v-btn>
    </v-btn-toggle>
    <v-select
      v-if="kind === 'other'"
      v-model="form.type"
      :label="t('lifeField.type')"
      :items="lifeLabelItems(t, 'type', otherTypes)"
      density="comfortable"
      variant="outlined"
    />
    <v-text-field v-model="form.title" :label="`${t('Title')} *`" :error-messages="errors.title" density="comfortable" variant="outlined" />
    <LifePostMarkdownEditor v-model="form.body" :label="t('Body')" :rows="8" :error-messages="errors.body" />

    <v-row v-if="isEvent" dense>
      <v-col cols="12" sm="6">
        <v-text-field v-model="form.startsAt" :label="t('Starts at')" type="datetime-local" density="comfortable" variant="outlined" />
      </v-col>
      <v-col cols="12" sm="6">
        <v-text-field v-model="form.endsAt" :label="t('Ends at')" type="datetime-local" :error-messages="errors.endsAt" density="comfortable" variant="outlined" />
      </v-col>
      <v-col cols="12">
        <v-text-field v-model="form.location" :label="t('lifeField.location')" :hint="t('lifeField.locationHint')" persistent-hint class="mb-4" maxlength="200" density="comfortable" variant="outlined" />
      </v-col>
    </v-row>

    <v-select v-model="form.visibility" :label="t('lifeField.visibility')" :items="lifeLabelItems(t, 'visibility', lifePostAudiences)" density="comfortable" variant="outlined" />

    <v-file-input
      :label="t('Upload image')"
      accept="image/png,image/jpeg,image/webp,image/gif"
      density="comfortable"
      variant="outlined"
      prepend-icon=""
      prepend-inner-icon="mdi-image-plus"
      :loading="imageUploadPending"
      @update:model-value="$emit('uploadImage', $event)"
    />
    <v-alert v-if="imageUploadErrorMessage" type="error" variant="tonal" class="mb-4">
      {{ imageUploadErrorMessage }}
    </v-alert>
    <template v-if="imagePreviewUrl">
      <v-img :src="imagePreviewUrl" height="160" cover class="life-post-image-preview mb-3" />
      <div class="d-flex justify-end mb-5">
        <v-btn variant="text" size="small" @click="$emit('clearImage')">
          {{ t("Clear image") }}
        </v-btn>
      </div>
    </template>

    <LifeEventRegistrationSettings
      v-if="isEvent || form.registrationEnabled"
      :form="form"
      @update-form="Object.assign(form, $event)"
    />

    <v-expansion-panels v-model="more" multiple variant="accordion" elevation="0">
      <v-expansion-panel value="more" :title="t('life.moreFields')">
        <v-expansion-panel-text eager>
          <v-row dense>
            <template v-if="!isEvent">
              <v-col cols="12" sm="6">
                <v-text-field v-model="form.startsAt" :label="t('Starts at')" type="datetime-local" density="comfortable" variant="outlined" />
              </v-col>
              <v-col cols="12" sm="6">
                <v-text-field v-model="form.endsAt" :label="t('Ends at')" type="datetime-local" :error-messages="errors.endsAt" density="comfortable" variant="outlined" />
              </v-col>
              <v-col cols="12">
                <v-text-field v-model="form.location" :label="t('lifeField.location')" :hint="t('lifeField.locationHint')" persistent-hint class="mb-4" maxlength="200" density="comfortable" variant="outlined" />
              </v-col>
            </template>
            <v-col cols="12">
              <v-text-field v-model="form.meta" :label="t('lifeField.meta')" :hint="t('lifeField.metaHint')" persistent-hint class="mb-4" density="comfortable" variant="outlined" />
            </v-col>
            <v-col cols="12" sm="5">
              <v-text-field v-model="form.ctaLabel" :label="t('Action label')" :error-messages="errors.ctaLabel" density="comfortable" variant="outlined" />
            </v-col>
            <v-col cols="12" sm="7">
              <v-text-field v-model="form.ctaUrl" :label="t('Action URL')" :placeholder="t('life.actionUrlPlaceholder')" :error-messages="errors.ctaUrl" density="comfortable" variant="outlined" />
            </v-col>
            <v-col cols="12" sm="6">
              <v-select v-model="form.sort" :label="t('life.sort.label')" :items="sortOptions" density="comfortable" variant="outlined" />
            </v-col>
            <v-col cols="12" sm="6">
              <v-select v-model="form.iconName" :label="t('lifeField.icon')" :items="lifeLabelItems(t, 'icon', lifePostIcons)" density="comfortable" variant="outlined" />
            </v-col>
          </v-row>
        </v-expansion-panel-text>
      </v-expansion-panel>
    </v-expansion-panels>
  </div>
</template>

<style scoped>
.life-post-image-preview { border-radius: var(--mbc-radius-md); }
</style>
