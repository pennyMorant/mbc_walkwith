<script setup lang="ts">
import { formatAdminDate } from "@/core/i18n/date_time";
import { useI18n } from "@/core/i18n/i18n";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import AdminRefreshAlert from "@/core/ui/AdminRefreshAlert.vue";

/** Writing down a contact, over the earlier ones. */
defineProps<{
  contacts: Array<{
    id: string;
    note: string;
    authorName: string;
    createdAt: string;
  }>;
  canWrite: boolean;
  disabled: boolean;
  pending: boolean;
  errorMessage: string;
  refreshErrorMessage: string;
}>();
defineEmits<{ retry: [] }>();

const note = defineModel<string>("note", { required: true });
const { locale, t } = useI18n();
</script>

<template>
  <div>
    <v-textarea
      v-if="canWrite"
      v-model="note"
      :label="t('contact.note')"
      :disabled="disabled"
      rows="3"
      auto-grow
      density="comfortable"
      variant="outlined"
    />
    <AdminRefreshAlert
      :message="refreshErrorMessage"
      :retry-label="t('common.refresh')"
      @retry="$emit('retry')"
    />
    <AdminDataState
      :pending="pending"
      :error-message="errorMessage"
      :empty="false"
      empty-title=""
      :retry-label="t('common.refresh')"
      @retry="$emit('retry')"
    >
      <p v-if="contacts.length === 0" class="contact-notes__none">
        {{ t("No follow-ups recorded.") }}
      </p>
      <ul v-else class="contact-notes" :aria-label="t('Follow-up records')">
        <li v-for="contact in contacts" :key="contact.id">
          <span class="contact-notes__side">{{ formatAdminDate(contact.createdAt, locale) }}</span>
          <span class="contact-notes__text">{{ contact.note }}</span>
          <span class="contact-notes__side">{{ contact.authorName || t("Admin") }}</span>
        </li>
      </ul>
    </AdminDataState>
  </div>
</template>

<style scoped>
.contact-notes {
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: var(--mbc-size-table);
  line-height: var(--mbc-leading-table);
}

.contact-notes__none {
  margin: 0;
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-table);
}

.contact-notes li {
  display: flex;
  gap: var(--mbc-space-md);
  padding-block: var(--mbc-space-md);
  border-top: 1px solid var(--mbc-line);
}

.contact-notes li:first-child {
  border-top: 0;
}

.contact-notes__side {
  flex: none;
  max-width: 30%;
  color: var(--mbc-text-2);
}

.contact-notes__text {
  flex: 1;
  min-width: 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
</style>
