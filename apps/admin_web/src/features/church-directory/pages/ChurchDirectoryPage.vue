<script setup lang="ts">
import { computed } from "vue";

import { useI18n } from "@/core/i18n/i18n";
import AdminConfirmAction from "@/core/ui/AdminConfirmAction.vue";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import AdminFilterSelect from "@/core/ui/AdminFilterSelect.vue";
import AdminPageHeader from "@/core/ui/AdminPageHeader.vue";
import AdminRefreshButton from "@/core/ui/AdminRefreshButton.vue";
import AdminShownCount from "@/core/ui/AdminShownCount.vue";
import AdminUnsavedChangesDialog from "@/core/ui/AdminUnsavedChangesDialog.vue";

import DirectoryEditorDrawer from "../components/DirectoryEditorDrawer.vue";
import DirectoryImportDialog from "../components/DirectoryImportDialog.vue";
import DirectoryResults from "../components/DirectoryResults.vue";
import { useDirectoryImport } from "../composables/use_directory_import";
import { useDirectoryPage } from "../composables/use_directory_page";

const { t } = useI18n();
const page = useDirectoryPage();
const list = useDirectoryImport();
const { canManage, editor, filters, filterState, pages, query, rows } = page;
const drawer = editor.drawer;
const shownItems = computed(() => [
  { title: t("common.all"), value: "" },
  ...(["all", "some", "none"] as const).map((value) => ({
    title: t(`directory.shown.${value}`),
    value
  }))
]);
</script>

<template>
  <div>
    <AdminPageHeader
      :title="t('nav.directory')"
      :subtitle="t('directory.pageSubtitle')"
    >
      <template #actions>
        <AdminRefreshButton
          :label="t('common.refresh')"
          :loading="query.isFetching.value"
          @refresh="page.refresh"
        />
        <template v-if="canManage">
          <v-btn variant="outlined" prepend-icon="mdi-upload" @click="list.open">
            {{ t("directory.import") }}
          </v-btn>
          <v-btn color="primary" prepend-icon="mdi-plus" @click="page.create">
            {{ t("directory.new") }}
          </v-btn>
        </template>
      </template>
    </AdminPageHeader>

    <v-card class="mt-4">
      <AdminFilterBar class="pa-4" :state="filterState">
        <template #search>
          <v-text-field
            v-model="filters.query"
            :placeholder="t('directory.search')"
            :aria-label="t('directory.search')"
            prepend-inner-icon="mdi-magnify"
            density="compact"
            variant="outlined"
            hide-details
          />
        </template>
        <AdminFilterSelect
          v-model="filters.shown"
          :label="t('directory.shown')"
          :items="shownItems"
        />
        <template #meta>
          <AdminShownCount :count="rows.length" :more="pages.more" />
        </template>
      </AdminFilterBar>
      <v-divider />
      <DirectoryResults
        :filter-state="filterState"
        :households="rows"
        :pages="pages"
        :pending="query.isPending.value"
        :error-message="page.listError.value"
        :refresh-error-message="page.refreshError.value"
        @open="(household) => editor.requestLeave(() => page.open(household))"
        @retry="page.refresh"
      />
    </v-card>

    <DirectoryEditorDrawer
      v-model="drawer"
      :household="page.household.value"
      :form="page.form"
      :errors="page.check.errors.value"
      :error-message="page.errorMessage.value"
      :can-manage="canManage"
      :can-pick-account="page.canPickAccount.value"
      :saving="page.saving.value"
      :working="page.working.value"
      @save="page.save"
      @remove="page.remove"
      @upload-photo="page.uploadPhoto"
      @remove-photo="page.removePhoto"
      @link="page.link"
    />
    <DirectoryImportDialog
      v-model="list.dialog.value"
      v-model:chosen="list.chosen.value"
      :file-name="list.fileName.value"
      :preview="list.preview.value"
      :reading="list.reading.value"
      :importing="list.importing.value"
      :error-message="list.errorMessage.value"
      @template="list.downloadTemplate"
      @choose="list.choose"
      @run="list.run"
    />
    <AdminConfirmAction :confirm="page.confirm" />
    <AdminUnsavedChangesDialog :guard="editor" />
  </div>
</template>
