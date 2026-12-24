<script setup lang="ts">
import type { LifePostType } from "@mbc/api-contracts";

import { useI18n } from "@/core/i18n/i18n";
import AdminSection from "@/core/ui/AdminSection.vue";
import type { FormErrors } from "@/core/ui/use_form_check";
import type {
  LifePostEditorForm,
  LifePostSaveField
} from "../life_post_editor_models";
import { lifeLabelItems } from "../life_post_presenters";
import LifeEventRegistrationSettings from "./LifeEventRegistrationSettings.vue";
import LifePostMarkdownEditor from "./LifePostMarkdownEditor.vue";

const form = defineModel<LifePostEditorForm>({ required: true });
defineProps<{
  lifePostTypes: readonly LifePostType[];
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
</script>

<template>
  <AdminSection :level="3" :title="t('lifePage.group.details')">
    <v-text-field v-model="form.title" :label="t('Title')" :error-messages="errors.title" variant="outlined" />
    <v-row dense>
      <v-col cols="12" md="6">
        <v-select v-model="form.type" :label="t('lifeField.type')" :items="lifeLabelItems(t, 'type', lifePostTypes)" variant="outlined" />
      </v-col>
      <v-col cols="12" md="6">
        <v-select v-model="form.visibility" :label="t('lifeField.visibility')" :items="lifeLabelItems(t, 'visibility', ['public', 'members', 'group', 'private'])" variant="outlined" />
      </v-col>
      <v-col cols="12" md="6">
        <v-select v-model="form.status" :label="t('lifeField.status')" :items="lifeLabelItems(t, 'status', ['draft', 'needs_review', 'published', 'archived'])" :error-messages="errors.status" variant="outlined" />
      </v-col>
      <v-col cols="12" md="6">
        <v-select v-model="form.sort" :label="t('life.sort.label')" :items="sortOptions" variant="outlined" />
      </v-col>
    </v-row>
    <v-text-field v-model="form.meta" :label="t('lifeField.meta')" :hint="t('lifeField.metaHint')" persistent-hint class="mb-4" variant="outlined" />
    <LifePostMarkdownEditor v-model="form.body" :label="t('Body')" :rows="8" />
  </AdminSection>

  <AdminSection :level="3" :title="t('lifePage.group.schedule')">
    <v-row dense>
      <v-col cols="12" md="6">
        <v-text-field v-model="form.startsAt" :label="t('Starts at')" type="datetime-local" variant="outlined" />
      </v-col>
      <v-col cols="12" md="6">
        <v-text-field v-model="form.endsAt" :label="t('Ends at')" type="datetime-local" :error-messages="errors.endsAt" variant="outlined" />
      </v-col>
      <v-col cols="12" md="5">
        <v-text-field v-model="form.ctaLabel" :label="t('Action label')" :error-messages="errors.ctaLabel" variant="outlined" />
      </v-col>
      <v-col cols="12" md="7">
        <v-text-field v-model="form.ctaUrl" :label="t('Action URL')" :placeholder="t('life.actionUrlPlaceholder')" :error-messages="errors.ctaUrl" variant="outlined" />
      </v-col>
    </v-row>
  </AdminSection>

  <AdminSection :level="3" :title="t('lifePage.group.image')">
    <v-file-input
      :label="t('Upload image')"
      accept="image/png,image/jpeg,image/webp,image/gif"
      variant="outlined"
      prepend-icon=""
      prepend-inner-icon="mdi-image-plus"
      :loading="imageUploadPending"
      @update:model-value="$emit('uploadImage', $event)"
    />
    <v-alert v-if="imageUploadErrorMessage" type="error" variant="tonal" class="mb-4">
      {{ imageUploadErrorMessage }}
    </v-alert>
    <v-img v-if="imagePreviewUrl" :src="imagePreviewUrl" height="160" cover class="life-post-image-preview mb-3" />
    <div v-if="imagePreviewUrl" class="d-flex justify-end mb-5">
      <v-btn variant="text" size="small" @click="$emit('clearImage')">
        {{ t("Clear image") }}
      </v-btn>
    </div>
    <v-select v-model="form.iconName" :label="t('lifeField.icon')" :items="lifeLabelItems(t, 'icon', lifePostIcons)" variant="outlined" />
  </AdminSection>

  <LifeEventRegistrationSettings :form="form" @update-form="Object.assign(form, $event)" />
</template>

<style scoped>
.life-post-image-preview { border-radius: var(--mbc-radius-md); }
</style>
