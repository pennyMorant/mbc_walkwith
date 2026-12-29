<script setup lang="ts">
import type { Sermon } from "@mbc/api-contracts";
import { useI18n } from "@/core/i18n/i18n";
import AdminConfirmAction from "@/core/ui/AdminConfirmAction.vue";
import AdminPublishActions from "@/core/ui/AdminPublishActions.vue";
import { useConfirmAction, withNames } from "@/core/ui/use_confirm_action";

import type { SermonMissing } from "../composables/use_sermon_editor_forms";

/**
 * The foot of the sermon editor, with what publishing still needs.
 */
const props = defineProps<{
  sermon: Sermon;
  errorMessage: string;
  /** What publishing still needs. */
  missing: SermonMissing[];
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
  goTo: [part: SermonMissing["part"]];
}>();

const { t } = useI18n();
const confirm = useConfirmAction();

function askArchive() {
  confirm.ask({
    title: withNames(t("confirm.sermonArchive.title"), { name: props.sermon.title }),
    message: t("confirm.sermonArchive.message"),
    confirmLabel: t("Archive"),
    color: "secondary",
    icon: "mdi-archive-outline",
    action: () => emit("archive")
  });
}

function askDelete() {
  confirm.ask({
    title: withNames(t("confirm.sermonDelete.title"), { name: props.sermon.title }),
    message: t("confirm.sermonDelete.message"),
    confirmLabel: t("Delete"),
    action: () => emit("delete")
  });
}
</script>

<template>
  <div>
    <AdminPublishActions
      :status="sermon.status"
      :error-message="errorMessage"
      :delete-label="t('sermons.deleteSermon')"
      :can-update="canUpdate"
      :can-publish="canPublish"
      :saving="saving"
      :publishing="publishing"
      :submitting="submitting"
      :command-pending="commandPending"
      @save="emit('save')"
      @publish="emit('publish')"
      @submit-review="emit('submitReview')"
      @return-draft="emit('returnDraft')"
      @archive="askArchive"
      @delete="askDelete"
    >
    <p v-if="sermon.status !== 'published' && missing.length" class="sermon-actions__missing">
      <span>{{ t("sermons.missing") }}</span>
      <button
        v-for="item in missing"
        :key="item.label"
        type="button"
        @click="emit('goTo', item.part)"
      >
        {{ item.label }}
      </button>
    </p>
    </AdminPublishActions>
    <AdminConfirmAction :confirm="confirm" />
  </div>
</template>

<style scoped>
.sermon-actions__missing {
  display: flex;
  flex-wrap: wrap;
  gap: var(--mbc-space-sm);
  margin: 0 0 var(--mbc-space-sm);
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-table);
}

.sermon-actions__missing button {
  color: var(--mbc-accent);
  font-weight: 600;
  text-decoration: underline;
}
</style>
