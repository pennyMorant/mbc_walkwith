<script setup lang="ts">
import type { AdminPrayerRequest } from "@mbc/api-contracts";
import { computed, ref, watch } from "vue";

import { useI18n } from "@/core/i18n/i18n";
import AdminConfirmDialog from "@/core/ui/AdminConfirmDialog.vue";
import AdminDrawerHeader from "@/core/ui/AdminDrawerHeader.vue";
import AdminResponsiveDrawer from "@/core/ui/AdminResponsiveDrawer.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";
import type { FormErrors } from "@/core/ui/use_form_check";
import type { AdminNameOption } from "@/core/query/use_admin_name_options";
import {
  prayerStatusLabel,
  prayerStatusTone,
  prayerVisibilityItems,
  prayerVisibilityLabel,
  prayerVisibilityTone
} from "../prayer_presenters";
import type { PrayerModerationForm } from "../prayer_workspace_models";

const open = defineModel<boolean>({ required: true });
const form = defineModel<PrayerModerationForm>("form", { required: true });
const props = defineProps<{
  request: AdminPrayerRequest | null;
  canModerate: boolean;
  /** What Save or Approve found missing, shown after a press. */
  errors: FormErrors<"groupId">;
  commandPending: boolean;
  errorMessage: string;
  savePending: boolean;
  approvePending: boolean;
  hidePending: boolean;
  archivePending: boolean;
  deletePending: boolean;
  /** Group names to share the request with; empty when groups cannot be read. */
  groupOptions: AdminNameOption[];
  canPickGroup: boolean;
}>();
const emit = defineEmits<{
  save: [];
  approve: [];
  hide: [];
  archive: [];
  delete: [];
}>();
const deleteDialog = ref(false);
const { t } = useI18n();
const requestSubtitle = computed(() => {
  if (!props.request) return "";
  const submitter = props.request.submitterName || t("Anonymous");
  return props.request.submitterEmail
    ? `${submitter} · ${props.request.submitterEmail}`
    : submitter;
});

watch(
  () => props.request?.id,
  () => {
    deleteDialog.value = false;
  }
);

function confirmDelete() {
  deleteDialog.value = false;
  emit("delete");
}
</script>

<template>
  <AdminResponsiveDrawer v-model="open" :desktop-width="560">
    <div v-if="request" class="prayer-moderation-drawer d-flex flex-column pa-6">
      <div class="flex-grow-1">
        <AdminDrawerHeader
          :title="request.title"
          :subtitle="requestSubtitle"
          :close-label="t('common.close')"
          @close="open = false"
        >
          <template #meta>
            <AdminStatusBadge
              :label="prayerStatusLabel(t, request.status)"
              :tone="prayerStatusTone(request.status)"
            />
            <AdminStatusBadge
              :label="prayerVisibilityLabel(t, request.visibility)"
              :tone="prayerVisibilityTone(request.visibility)"
            />
          </template>
        </AdminDrawerHeader>

        <v-alert type="info" variant="tonal" class="mt-6">
          {{ t("prayer.sensitiveNotice") }}
        </v-alert>
        <v-alert
          v-if="errorMessage"
          type="error"
          variant="tonal"
          class="mt-4"
        >
          {{ errorMessage }}
        </v-alert>
        <div class="mt-6 text-body-1 prayer-body">{{ request.body }}</div>
        <v-divider class="my-6" />

        <v-form id="prayer-moderation-form" @submit.prevent="emit('save')">
          <v-select
            v-model="form.visibility"
            :label="t('Visibility')"
            :items="prayerVisibilityItems(t)"
            density="comfortable"
            variant="outlined"
            :disabled="!canModerate || commandPending"
          />
          <v-autocomplete
            v-if="form.visibility === 'group' && canPickGroup"
            v-model="form.groupId"
            :label="t('Group')"
            :items="groupOptions"
            :no-data-text="t('filters.noMatches')"
            :error-messages="errors.groupId"
            density="comfortable"
            variant="outlined"
            :disabled="!canModerate || commandPending"
          />
          <!-- Without access to groups the group cannot be picked here; a
               press that needs one turns this note into the field's error. -->
          <p
            v-else-if="form.visibility === 'group'"
            class="text-body-2 mb-4"
            :class="errors.groupId.length ? 'text-error' : 'text-medium-emphasis'"
          >
            {{ t("prayer.groupNeedsAccess") }}
          </p>
          <v-textarea
            v-model="form.moderationNote"
            :label="t('Moderation note')"
            rows="4"
            density="comfortable"
            variant="outlined"
            :disabled="!canModerate || commandPending"
          />
          <v-switch
            v-model="form.notifyAppOnApprove"
            :label="t('prayer.notifyAppOnApprove')"
            :hint="t('prayer.notifyAppOnApproveHint')"
            color="primary"
            density="comfortable"
            persistent-hint
            :disabled="!canModerate || commandPending"
          />
        </v-form>

        <div class="d-flex flex-wrap ga-2 mt-6">
          <v-btn
            variant="outlined"
            :disabled="!canModerate || commandPending"
            :loading="approvePending"
            @click="emit('approve')"
          >
            {{ t("Approve") }}
          </v-btn>
          <v-btn
            variant="outlined"
            :disabled="!canModerate || commandPending"
            :loading="hidePending"
            @click="emit('hide')"
          >
            {{ t("Hide") }}
          </v-btn>
          <v-btn
            variant="outlined"
            :disabled="!canModerate || commandPending"
            :loading="archivePending"
            @click="emit('archive')"
          >
            {{ t("Archive") }}
          </v-btn>
          <v-spacer />
          <v-btn
            icon
            size="small"
            density="comfortable"
            color="error"
            variant="text"
            :aria-label="t('Delete')"
            :title="t('Delete')"
            :disabled="!canModerate || commandPending"
            @click="deleteDialog = true"
          >
            <v-icon icon="mdi-delete-outline" size="18" />
          </v-btn>
        </div>
      </div>

      <div class="admin-drawer-footer d-flex justify-end ga-2 mt-6 mx-n6 mb-n6 px-6 pb-6">
        <v-btn variant="text" @click="open = false">
          {{ t("common.cancel") }}
        </v-btn>
        <v-btn
          type="submit"
          form="prayer-moderation-form"
          color="primary"
          :disabled="!canModerate || commandPending"
          :loading="savePending"
        >
          {{ t("Save moderation details") }}
        </v-btn>
      </div>
    </div>
  </AdminResponsiveDrawer>

  <AdminConfirmDialog
    v-model="deleteDialog"
    :title="t('Delete prayer request?')"
    :message="t('This permanently removes the prayer request content.')"
    :confirm-label="t('Delete')"
    :cancel-label="t('common.cancel')"
    color="error"
    icon="mdi-delete-outline"
    :loading="deletePending"
    @confirm="confirmDelete"
  />
</template>

<style scoped>
/* The footer rests at the drawer's foot even when the request is short. */
.prayer-moderation-drawer {
  min-height: 100%;
}

.prayer-body {
  white-space: pre-wrap;
}
</style>
