<script setup lang="ts">
import { useI18n } from "@/core/i18n/i18n";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import AdminPageHeader from "@/core/ui/AdminPageHeader.vue";
import AdminRefreshButton from "@/core/ui/AdminRefreshButton.vue";
import AdminUnsavedChangesDialog from "@/core/ui/AdminUnsavedChangesDialog.vue";

import WorshipLinksCard from "../components/WorshipLinksCard.vue";
import WorshipScheduleCard from "../components/WorshipScheduleCard.vue";
import { useWorshipPage } from "../composables/use_worship_page";

const { t } = useI18n();
const {
  canManage,
  clearsLinks,
  errorMessage,
  guard,
  links,
  linksError,
  linksErrors,
  query,
  reload,
  saveLinks,
  saveSchedule,
  savingLinks,
  savingSchedule,
  scheduleError,
  scheduleErrors,
  scheduleForm,
  services,
  timeZone
} = useWorshipPage();
</script>

<template>
  <div>
    <AdminPageHeader :title="t('nav.worship')" :subtitle="t('worship.pageSubtitle')">
      <template #actions>
        <AdminRefreshButton
          :label="t('common.refresh')"
          :loading="query.isFetching.value"
          @refresh="reload"
        />
      </template>
    </AdminPageHeader>
    <AdminDataState
      :pending="query.isPending.value"
      :error-message="errorMessage"
      :empty="false"
      empty-title=""
      :retry-label="t('common.refresh')"
      @retry="reload"
    >
      <WorshipLinksCard
        :services="services"
        :time-zone="timeZone"
        :links="links"
        :errors="linksErrors"
        :error-message="linksError"
        :disabled="!canManage"
        :saving="savingLinks"
        @save="saveLinks"
      />
      <WorshipScheduleCard
        :form="scheduleForm"
        :errors="scheduleErrors"
        :error-message="scheduleError"
        :clears-links="clearsLinks"
        :time-zone="timeZone"
        :disabled="!canManage"
        :saving="savingSchedule"
        @save="saveSchedule"
      />
    </AdminDataState>
    <AdminUnsavedChangesDialog :guard="guard" />
  </div>
</template>
