<script setup lang="ts">
import type { MemberProfile } from "@mbc/api-contracts";
import { computed, nextTick, watch } from "vue";

import { useI18n } from "@/core/i18n/i18n";
import type { AdminNameOption } from "@/core/query/use_admin_name_options";
import AdminConfirmDialog from "@/core/ui/AdminConfirmDialog.vue";
import AdminDrawerHeader from "@/core/ui/AdminDrawerHeader.vue";
import AdminResponsiveDrawer from "@/core/ui/AdminResponsiveDrawer.vue";
import AdminRetryAlert from "@/core/ui/AdminRetryAlert.vue";
import { useDrawerDirtyGuard } from "@/core/ui/use_drawer_dirty_guard";
import type { FormErrors } from "@/core/ui/use_form_check";

import type {
  MemberEditorForm,
  MemberSaveField
} from "../member_workspace_models";
import MemberNotificationFields from "./MemberNotificationFields.vue";
import MemberProfileFields from "./MemberProfileFields.vue";

const drawer = defineModel<boolean>({ required: true });
const props = defineProps<{
  title: string;
  member: MemberProfile | null;
  creating: boolean;
  form: MemberEditorForm;
  detailLoading: boolean;
  detailErrorMessage: string;
  commandErrorMessage: string;
  canManage: boolean;
  errors: FormErrors<MemberSaveField>;
  saving: boolean;
  /** Group names to pick the fellowship group from; null when the account
   * cannot read groups, which hides the field. */
  groupOptions: AdminNameOption[] | null;
}>();

const emit = defineEmits<{
  retry: [];
  save: [];
}>();

const { t } = useI18n();
const editorDisabled = computed(() => !props.canManage || props.saving);
// The form shows once the member has loaded (or a new one is being made).
const formVisible = computed(
  () =>
    !props.detailLoading &&
    !props.detailErrorMessage &&
    (props.creating || Boolean(props.member))
);
const dirtyGuard = useDrawerDirtyGuard(() => props.form);

watch(
  [drawer, () => props.member?.id, () => props.detailLoading],
  async ([open, , loading]) => {
    if (open && !loading) {
      await nextTick();
      dirtyGuard.markClean();
    }
  }
);

watch(
  () => props.saving,
  async (saving, prevSaving) => {
    if (prevSaving && !saving && !props.commandErrorMessage && drawer.value) {
      await nextTick();
      dirtyGuard.markClean();
    }
  }
);

function handleDrawerUpdate(open: boolean) {
  if (!open) {
    dirtyGuard.requestClose(() => {
      drawer.value = false;
    });
    return;
  }
  drawer.value = true;
}
</script>

<template>
  <AdminResponsiveDrawer :model-value="drawer" :desktop-width="500" @update:model-value="handleDrawerUpdate">
    <div class="member-editor-drawer d-flex flex-column pa-6">
      <div class="flex-grow-1">
        <AdminDrawerHeader
          :title="title"
          :close-label="t('common.close')"
          @close="handleDrawerUpdate(false)"
        />

        <v-progress-linear
          v-if="detailLoading"
          indeterminate
          color="primary"
          class="mt-6"
        />
        <AdminRetryAlert
          v-else-if="detailErrorMessage"
          :message="detailErrorMessage"
          :retry-label="t('common.refresh')"
          class="mt-6"
          @retry="emit('retry')"
        />

        <v-form
          v-else-if="formVisible"
          id="member-editor-form"
          class="mt-6"
          @submit.prevent="emit('save')"
        >
          <MemberProfileFields
            :form="form"
            :errors="errors"
            :disabled="editorDisabled"
            :group-options="groupOptions"
          />
          <MemberNotificationFields :form="form" :disabled="editorDisabled" />

          <v-alert
            v-if="commandErrorMessage"
            type="error"
            variant="tonal"
            class="mt-6"
          >
            {{ commandErrorMessage }}
          </v-alert>
        </v-form>
      </div>

      <div class="admin-drawer-footer d-flex justify-end ga-2 mt-6 mx-n6 mb-n6 px-6 pb-6">
        <v-btn variant="text" @click="handleDrawerUpdate(false)">
          {{ t("common.cancel") }}
        </v-btn>
        <v-btn
          v-if="canManage && formVisible"
          type="submit"
          form="member-editor-form"
          color="primary"
          :disabled="saving"
          :loading="saving"
        >
          {{ t("common.save") }}
        </v-btn>
      </div>
    </div>
  </AdminResponsiveDrawer>
  <AdminConfirmDialog
    v-model="dirtyGuard.confirmOpen.value"
    :title="t('action.unsavedTitle')"
    :message="t('action.unsavedMessage')"
    :confirm-label="t('action.discard')"
    :cancel-label="t('action.keepEditing')"
    confirm-color="warning"
    @confirm="dirtyGuard.confirmDiscard"
    @cancel="dirtyGuard.cancelDiscard"
  />
</template>

<style scoped>
/* The footer rests at the drawer's foot even when the form is short. */
.member-editor-drawer {
  min-height: 100%;
}
</style>
