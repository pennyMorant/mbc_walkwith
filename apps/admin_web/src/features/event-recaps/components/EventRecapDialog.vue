<script setup lang="ts">
import type { EventRecap, LifePost } from "@mbc/api-contracts";

import { useAdminAuthStore } from "@/core/auth/auth_store";
import { useI18n } from "@/core/i18n/i18n";
import AdminDialogHeader from "@/core/ui/AdminDialogHeader.vue";
import AdminUnsavedChangesDialog from "@/core/ui/AdminUnsavedChangesDialog.vue";
import ContentLocalizationCard from "@/features/content-localization/components/ContentLocalizationCard.vue";
import LifePostMarkdownEditor from "@/features/life-posts/components/LifePostMarkdownEditor.vue";

import { useEventRecapEditor } from "../composables/use_event_recap_editor";
import EventRecapConfirmDialog from "./EventRecapConfirmDialog.vue";
import EventRecapPhotos from "./EventRecapPhotos.vue";

const props = defineProps<{ post: LifePost; recap: EventRecap | null }>();
const open = defineModel<boolean>({ required: true });
const { t } = useI18n();
const authStore = useAdminAuthStore();
const {
  canEdit,
  canPublish,
  check,
  confirm,
  confirming,
  conflict,
  consentConfirmed,
  errorMessage,
  form,
  guard,
  isPublished,
  pending,
  photos,
  recap: saved,
  reload,
  requestPublish,
  save,
  translationDrafts,
  unpublish
} = useEventRecapEditor({ open, post: props.post, recap: props.recap, t });
const { uploading, uploaded } = photos;
const { errors } = check;
const { drawer: shown } = guard;
</script>

<template>
  <v-dialog
    v-model="shown"
    :aria-label="t('eventRecap.title')"
    max-width="960"
    scrollable
    :persistent="pending"
  >
    <v-card>
      <AdminDialogHeader
        :title="t('eventRecap.title')"
        :subtitle="post.title"
        :close-label="t('common.close')"
        :close-disabled="pending"
        @close="shown = false"
      />
      <v-card-text>
        <fieldset class="event-recap__fields" :disabled="!canEdit || pending">
          <LifePostMarkdownEditor
            v-model="form.body"
            :label="t('eventRecap.body')"
            :rows="6"
          />
          <p v-if="errors.body.length" class="event-recap__error" role="alert">
            {{ errors.body[0] }}
          </p>
          <EventRecapPhotos
            class="mb-6"
            :editor="photos"
            :disabled="!canEdit || pending"
          />
          <v-text-field
            v-model="form.videoUrl"
            :label="t('eventRecap.video')"
            :hint="t('eventRecap.videoHint')"
            :error-messages="errors.videoUrl"
            :disabled="!canEdit || pending"
            persistent-hint
            class="mb-3"
            type="url"
            variant="outlined"
          />
          <v-text-field
            v-model="form.albumUrl"
            :label="t('eventRecap.album')"
            :hint="t('eventRecap.albumHint')"
            :error-messages="errors.albumUrl"
            :disabled="!canEdit || pending"
            persistent-hint
            type="url"
            variant="outlined"
          />
        </fieldset>
        <ContentLocalizationCard
          v-if="saved && saved.body"
          :key="saved.id"
          v-model:drafts="translationDrafts"
          inset
          resource-type="event_recap"
          :resource-id="saved.id"
          :revision="saved.textVersion"
          :fields="{ body: saved.body }"
          :can-edit="canEdit"
          :can-use-ai="authStore.can('ai:use')"
          :source-locale="form.sourceLocale"
          @update:source-locale="form.sourceLocale = $event"
        />
      </v-card-text>
      <div class="event-recap__footer">
        <v-alert
          v-if="errorMessage && !confirming"
          type="error"
          variant="tonal"
          density="compact"
          role="alert"
        >
          {{ errorMessage }}
          <template v-if="conflict" #append>
            <v-btn size="small" variant="outlined" @click="reload">
              {{ t("eventRecap.reload") }}
            </v-btn>
          </template>
        </v-alert>
        <p class="event-recap__status">
          {{
            uploading > 0
              ? t("eventRecap.waitForUploads")
              : t(isPublished ? "eventRecap.isPublished" : "eventRecap.isDraft")
          }}
        </p>
        <div class="d-flex flex-wrap justify-end ga-2">
          <v-btn
            v-if="isPublished && canPublish"
            variant="outlined"
            :disabled="pending"
            @click="unpublish"
          >
            {{ t("eventRecap.unpublish") }}
          </v-btn>
          <v-btn
            v-if="canEdit"
            :variant="isPublished ? 'flat' : 'outlined'"
            :color="isPublished ? 'primary' : undefined"
            :disabled="uploading > 0"
            :loading="pending"
            @click="save"
          >
            {{ t(isPublished ? "common.save" : "eventRecap.saveDraft") }}
          </v-btn>
          <v-btn
            v-if="!isPublished && canPublish"
            color="primary"
            :disabled="uploading > 0 || pending"
            @click="requestPublish"
          >
            {{ t("eventRecap.publish") }}
          </v-btn>
        </div>
      </div>
    </v-card>
    <EventRecapConfirmDialog
      v-model:consent="consentConfirmed"
      :purpose="confirming"
      :has-photos="uploaded.length > 0"
      :loading="pending"
      :error-message="errorMessage"
      @close="confirming = null"
      @confirm="confirm"
    />
    <AdminUnsavedChangesDialog :guard="guard" />
  </v-dialog>
</template>

<style scoped>
.event-recap__fields {
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
}

.event-recap__error {
  margin: -8px 0 var(--mbc-space-lg);
  color: rgb(var(--v-theme-error));
  font-size: var(--mbc-size-table);
}

.event-recap__footer {
  display: grid;
  padding: 12px 24px 20px;
  border-top: 1px solid var(--mbc-line);
  gap: 10px;
}

.event-recap__status {
  margin: 0;
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-table);
}
</style>
