<script setup lang="ts">
import { formatApiErrorMessage } from "@/core/api/api_errors";
import { useI18n } from "@/core/i18n/i18n";
import AdminMemberPicker from "@/core/ui/AdminMemberPicker.vue";
import AdminPanelHeader from "@/core/ui/AdminPanelHeader.vue";

defineProps<{
  canExport: boolean;
  canGenerate: boolean;
  /** `users:read`: the member is picked by name; otherwise not offered. */
  canPickMember: boolean;
  form: {
    year: number;
    userId: string;
    donorName: string;
    donorEmail: string;
  };
  error: unknown;
  generate: () => void;
  isGenerating: boolean;
}>();

const { t } = useI18n();
</script>

<template>
  <v-card class="giving-statement">
    <AdminPanelHeader :title="t('givingStatement.title')" />
    <v-form class="giving-statement-form" @submit.prevent="generate">
      <v-text-field
        v-model.number="form.year"
        :label="t('givingStatement.taxYear')"
        type="number"
        density="comfortable"
        variant="outlined"
      />
      <AdminMemberPicker
        v-model="form.userId"
        :enabled="canPickMember"
        :label="t('givingStatement.member')"
        :hint="t('givingStatement.memberHint')"
        persistent-hint
        density="comfortable"
        explain-when-hidden
      />
      <v-text-field
        v-model="form.donorName"
        :label="t('givingStatement.donorName')"
        density="comfortable"
        variant="outlined"
      />
      <v-text-field
        v-model="form.donorEmail"
        :label="t('givingStatement.donorEmail')"
        type="email"
        density="comfortable"
        variant="outlined"
      />
      <v-alert
        v-if="error"
        type="error"
        variant="tonal"
        class="mb-4"
      >
        {{
          formatApiErrorMessage(error, t)
        }}
      </v-alert>
      <v-btn
        type="submit"
        color="primary"
        block
        :disabled="!canExport || !canGenerate"
        :loading="isGenerating"
      >
        {{ t("givingStatement.generate") }}
      </v-btn>
    </v-form>
  </v-card>
</template>

<style scoped>
.giving-statement {
  padding: var(--mbc-space-lg);
}

.giving-statement-form {
  margin-top: var(--mbc-space-lg);
}

/* The member hint runs to two lines; its lines keep the caption leading. */
.giving-statement-form :deep(.v-messages__message) {
  line-height: var(--mbc-leading-caption);
}
</style>
