<script setup lang="ts">
import { computed } from "vue";

import { useI18n } from "@/core/i18n/i18n";

/**
 * The foot of an editor for content that is published: save, the one step
 * that is next, and what is rarely needed under More. Publish and submit
 * save what is in the form first. A published record is changed only by who
 * may publish.
 */
const props = defineProps<{
  /** Null for a record not saved yet. */
  status: string | null;
  errorMessage: string;
  deleteLabel: string;
  canUpdate: boolean;
  canPublish: boolean;
  saving: boolean;
  publishing: boolean;
  submitting: boolean;
  commandPending: boolean;
}>();
const emit = defineEmits<{
  save: [];
  publish: [];
  submitReview: [];
  returnDraft: [];
  archive: [];
  delete: [];
}>();

const { t } = useI18n();
const published = computed(() => props.status === "published");
const editable = computed(
  () => props.canUpdate && (!published.value || props.canPublish)
);
</script>

<template>
  <div>
    <v-alert v-if="errorMessage" type="error" variant="tonal" class="mb-3">
      {{ errorMessage }}
    </v-alert>
    <slot />
    <div class="d-flex align-center ga-2">
      <v-menu v-if="status">
        <template #activator="{ props: menu }">
          <v-btn
            v-bind="menu"
            variant="text"
            append-icon="mdi-chevron-down"
            :disabled="!editable || commandPending"
          >
            {{ t("action.more") }}
          </v-btn>
        </template>
        <v-list density="compact">
          <v-list-item
            v-if="status !== 'draft'"
            :title="t('action.returnDraft')"
            @click="emit('returnDraft')"
          />
          <v-list-item
            v-if="status !== 'archived'"
            :title="t('Archive')"
            @click="emit('archive')"
          />
          <v-list-item
            class="text-error"
            :title="deleteLabel"
            @click="emit('delete')"
          />
        </v-list>
      </v-menu>
      <v-spacer />
      <v-btn
        v-if="published"
        color="primary"
        :loading="saving"
        :disabled="!editable || commandPending"
        @click="emit('save')"
      >
        {{ t("Save changes") }}
      </v-btn>
      <template v-else>
        <v-btn
          variant="outlined"
          :loading="saving"
          :disabled="!editable || commandPending"
          @click="emit('save')"
        >
          {{ t("action.saveDraft") }}
        </v-btn>
        <v-btn
          v-if="canPublish"
          color="primary"
          :loading="publishing"
          :disabled="commandPending"
          @click="emit('publish')"
        >
          {{ t("Publish") }}
        </v-btn>
        <v-btn
          v-else-if="status !== 'needs_review'"
          color="primary"
          :loading="submitting"
          :disabled="!editable || commandPending"
          @click="emit('submitReview')"
        >
          {{ t("action.submitReview") }}
        </v-btn>
      </template>
    </div>
  </div>
</template>
