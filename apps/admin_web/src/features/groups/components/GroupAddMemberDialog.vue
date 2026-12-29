<script setup lang="ts">
import { ref, watch } from "vue";

import { useI18n } from "@/core/i18n/i18n";
import AdminDialogActions from "@/core/ui/AdminDialogActions.vue";
import AdminDialogHeader from "@/core/ui/AdminDialogHeader.vue";
import AdminMemberPicker from "@/core/ui/AdminMemberPicker.vue";
import { useFormCheck } from "@/core/ui/use_form_check";

/** Puts a member in the group without waiting for them to apply. */
const open = defineModel<boolean>({ required: true });
defineProps<{
  groupName: string;
  canPickMember: boolean;
  adding: boolean;
  errorMessage: string;
}>();
const emit = defineEmits<{ add: [userId: string] }>();

const { t } = useI18n();
const userId = ref("");
const check = useFormCheck(() => ({
  userId: userId.value ? null : t("form.choose")
}));
watch(open, () => {
  userId.value = "";
  check.reset();
});

function add() {
  if (check.check()) emit("add", userId.value);
}
</script>

<template>
  <v-dialog v-model="open" max-width="480" :aria-label="t('groups.addMember')">
    <v-card>
      <AdminDialogHeader
        :title="t('groups.addMember')"
        :subtitle="groupName"
        :close-label="t('common.close')"
        @close="open = false"
      />
      <v-card-text>
        <AdminMemberPicker
          v-model="userId"
          :enabled="canPickMember"
          :label="t('Member')"
          :error-messages="check.errors.value.userId"
          :disabled="adding"
          density="comfortable"
          explain-when-hidden
        />
      </v-card-text>
      <AdminDialogActions
        :cancel-label="t('common.cancel')"
        :confirm-label="t('groups.addMember')"
        :loading="adding"
        :confirm-disabled="!canPickMember"
        :error-message="errorMessage"
        @cancel="open = false"
        @confirm="add"
      />
    </v-card>
  </v-dialog>
</template>
