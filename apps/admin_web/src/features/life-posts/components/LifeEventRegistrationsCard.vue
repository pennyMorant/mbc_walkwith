<script setup lang="ts">
import type {
  EventRegistration,
  EventRegistrationStatus,
  LifePost
} from "@mbc/api-contracts";

import { useI18n } from "@/core/i18n/i18n";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import AdminFilterSelect from "@/core/ui/AdminFilterSelect.vue";
import AdminPanelHeader from "@/core/ui/AdminPanelHeader.vue";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";
import { emptyListText } from "@/core/ui/empty_list_text";
import { eventRegistrationCountLabel } from "../life_event_registration_presenters";
import { lifeLabelItems } from "../life_post_presenters";
import type {
  CheckInCodeDialog,
  RegistrationCreateDialog,
  RegistrationDialog,
  RegistrationEditDialog,
  RegistrationFilters,
  RegistrationFormErrors
} from "../life_event_registration_workspace";
import LifeEventCheckInCodeDialog from "./LifeEventCheckInCodeDialog.vue";
import LifeEventRegistrationCreateDialog from "./LifeEventRegistrationCreateDialog.vue";
import LifeEventRegistrationEditDialog from "./LifeEventRegistrationEditDialog.vue";
import LifeEventRegistrationList from "./LifeEventRegistrationList.vue";

defineProps<{
  post: LifePost;
  filters: RegistrationFilters;
  filterState: AdminFilterBarState;
  registrations: EventRegistration[];
  page: number;
  pageCount: number;
  total: number;
  pending: boolean;
  fetching: boolean;
  initialErrorMessage: string;
  refreshErrorMessage: string;
  commandErrorMessage: string;
  dialogErrorMessages: Record<RegistrationDialog, string>;
  formErrors: RegistrationFormErrors;
  editDialog: RegistrationEditDialog;
  createDialog: RegistrationCreateDialog;
  checkInCodeDialog: CheckInCodeDialog;
  exportLoading: boolean;
  updateStatusLoading: boolean;
  updateLoading: boolean;
  createLoading: boolean;
  checkInCodeLoading: boolean;
  commandPending: boolean;
  formatDateTime: (value: string | null | undefined) => string;
}>();

const emit = defineEmits<{
  addRegistration: [];
  createCheckInCode: [];
  rotateCheckInCode: [];
  exportCsv: [];
  retry: [];
  updatePage: [page: number];
  editRegistration: [registration: EventRegistration];
  updateStatus: [request: {
    registrationId: string;
    status: EventRegistrationStatus;
  }];
  closeEdit: [];
  saveEdit: [];
  closeCreate: [];
  saveCreate: [];
  closeCheckInCode: [];
}>();

const { t } = useI18n();
</script>

<template>
  <v-card class="registrations-card mb-6">
    <div class="d-flex flex-column ga-4">
      <AdminPanelHeader
        :title="t('Event registrations')"
        :subtitle="`${post.registrationSummary.registeredCount}/${post.registrationSummary.capacity ?? '∞'} ${t('Registered')} · ${eventRegistrationCountLabel(total, t)}`"
      >
        <template #actions>
          <v-tooltip :text="t('Add registration')">
            <template #activator="{ props: activatorProps }">
              <v-btn
                v-bind="activatorProps"
                icon="mdi-account-plus-outline"
                :aria-label="t('Add registration')"
                size="small"
                variant="text"
                class="registrations-card__action"
                :disabled="commandPending"
                @click="emit('addRegistration')"
              />
            </template>
          </v-tooltip>
          <v-tooltip :text="t('Check-in QR')">
            <template #activator="{ props: activatorProps }">
              <v-btn
                v-bind="activatorProps"
                icon="mdi-qrcode"
                :aria-label="t('Check-in QR')"
                size="small"
                variant="text"
                class="registrations-card__action"
                :disabled="commandPending"
                :loading="checkInCodeLoading"
                @click="emit('createCheckInCode')"
              />
            </template>
          </v-tooltip>
          <v-tooltip :text="t('Export CSV')">
            <template #activator="{ props: activatorProps }">
              <v-btn
                v-bind="activatorProps"
                icon="mdi-download-outline"
                :aria-label="t('Export CSV')"
                size="small"
                variant="text"
                class="registrations-card__action"
                :disabled="commandPending"
                :loading="exportLoading"
                @click="emit('exportCsv')"
              />
            </template>
          </v-tooltip>
        </template>
      </AdminPanelHeader>

      <AdminFilterBar :state="filterState">
        <template #search>
          <v-text-field
            v-model="filters.query"
            :placeholder="t('Search')"
            :aria-label="t('Search')"
            prepend-inner-icon="mdi-magnify"
            density="compact"
            variant="outlined"
            hide-details
          />
        </template>
        <AdminFilterSelect
          v-model="filters.status"
          :label="t('Status')"
          :items="lifeLabelItems(t, 'registrationStatus', ['', 'confirmed', 'cancelled', 'checked_in', 'absent'])"
        />
      </AdminFilterBar>
    </div>

    <v-progress-linear
      v-if="fetching"
      indeterminate
      color="primary"
      class="mt-3"
    />
    <v-alert v-if="refreshErrorMessage" type="warning" variant="tonal" class="mt-3">
      {{ refreshErrorMessage }}
    </v-alert>
    <v-alert v-if="commandErrorMessage" type="error" variant="tonal" class="mt-3">
      {{ commandErrorMessage }}
    </v-alert>
    <AdminDataState
      :pending="pending"
      :error-message="initialErrorMessage"
      :empty="registrations.length === 0"
      :empty-title="emptyListText(t, filterState, 'No registrations match the current filters.', 'empty.registrations')"
      empty-icon="mdi-account-multiple-outline"
      :retry-label="t('common.retry')"
      @retry="emit('retry')"
    >
      <LifeEventRegistrationList
        :registrations="registrations"
        :update-status-loading="commandPending || updateStatusLoading"
        :format-date-time="formatDateTime"
        @edit="emit('editRegistration', $event)"
        @update-status="emit('updateStatus', $event)"
      />
    </AdminDataState>
    <v-pagination
      v-if="pageCount > 1"
      :model-value="page"
      :length="pageCount"
      :total-visible="5"
      density="compact"
      class="mt-3"
      @update:model-value="emit('updatePage', $event)"
    />

    <LifeEventRegistrationEditDialog
      :dialog="editDialog"
      :max-party-size="post.registrationMaxPartySize"
      :loading="updateLoading"
      :error-message="dialogErrorMessages.edit"
      :errors="formErrors.edit"
      @close="emit('closeEdit')"
      @save="emit('saveEdit')"
    />
    <LifeEventRegistrationCreateDialog
      :dialog="createDialog"
      :max-party-size="post.registrationMaxPartySize"
      :loading="createLoading"
      :error-message="dialogErrorMessages.create"
      :errors="formErrors.create"
      @close="emit('closeCreate')"
      @save="emit('saveCreate')"
    />
    <LifeEventCheckInCodeDialog
      :show="checkInCodeDialog.show"
      :code="checkInCodeDialog.code"
      :post="post"
      :loading="checkInCodeLoading"
      :error-message="dialogErrorMessages.checkInCode"
      @close="emit('closeCheckInCode')"
      @rotate="emit('rotateCheckInCode')"
    />
  </v-card>
</template>

<style scoped>
/* Card padding 20, 16 on phones. */
.registrations-card {
  padding: calc(var(--mbc-space-lg) + var(--mbc-space-xs));
}

.registrations-card__action {
  color: var(--mbc-text-2);
}

@media (max-width: 599px) {
  .registrations-card {
    padding: var(--mbc-space-lg);
  }
}
</style>
