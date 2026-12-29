<script setup lang="ts">
import { formatAdminDate } from "@/core/i18n/date_time";
import { useI18n } from "@/core/i18n/i18n";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";

import { contactIsDue } from "./contact_record";

/** The next contact in a list: its day, and that it is due while still open. */
defineProps<{ value: string | null; open: boolean }>();

const { locale, t } = useI18n();
</script>

<template>
  <span v-if="value" class="d-inline-flex align-center ga-2">
    {{ formatAdminDate(value, locale) }}
    <AdminStatusBadge
      v-if="open && contactIsDue(value)"
      :label="t('contact.due')"
      tone="warning"
    />
  </span>
  <span v-else class="text-disabled" :title="t('Not scheduled')">—</span>
</template>
