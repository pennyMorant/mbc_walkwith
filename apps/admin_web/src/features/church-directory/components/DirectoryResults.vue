<script setup lang="ts">
import type { DirectoryHousehold } from "@mbc/api-contracts";

import { useI18n } from "@/core/i18n/i18n";
import type { ListPages } from "@/core/query/use_paged_list_query";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import AdminLoadMore from "@/core/ui/AdminLoadMore.vue";
import AdminMobileRecord from "@/core/ui/AdminMobileRecord.vue";
import AdminRefreshAlert from "@/core/ui/AdminRefreshAlert.vue";
import AdminResponsiveTable from "@/core/ui/AdminResponsiveTable.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";
import AdminTableActionRow from "@/core/ui/AdminTableActionRow.vue";
import { emptyListText } from "@/core/ui/empty_list_text";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";

import { householdShown, personName, shownTones } from "../directory_models";

defineProps<{
  filterState: AdminFilterBarState;
  households: DirectoryHousehold[];
  pages: ListPages;
  pending: boolean;
  errorMessage: string;
  refreshErrorMessage: string;
}>();
defineEmits<{ open: [household: DirectoryHousehold]; retry: [] }>();

const { t } = useI18n();

function adults({ people }: DirectoryHousehold) {
  return people.filter((person) => !person.isChild).map(personName).join(" · ");
}

function children({ people }: DirectoryHousehold) {
  return people.filter((person) => person.isChild).map(personName).join(" · ");
}

function contacts({ people }: DirectoryHousehold) {
  return people.flatMap(({ phone, email }) => phone || email || []);
}
</script>

<template>
  <AdminRefreshAlert
    class="ma-4 mb-0"
    :message="refreshErrorMessage"
    :retry-label="t('common.refresh')"
    @retry="$emit('retry')"
  />
  <AdminDataState
    :pending="pending"
    :error-message="errorMessage"
    :empty="households.length === 0"
    :empty-title="emptyListText(t, filterState, 'directory.noMatches', 'directory.empty')"
    empty-icon="mdi-card-account-phone-outline"
    :retry-label="t('common.refresh')"
    @retry="$emit('retry')"
  >
    <AdminResponsiveTable>
      <template #desktop>
        <v-table density="comfortable" hover>
          <thead>
            <tr>
              <th>{{ t("directory.household") }}</th>
              <th>{{ t("directory.city") }}</th>
              <th>{{ t("directory.contact") }}</th>
              <th>{{ t("directory.shown") }}</th>
            </tr>
          </thead>
          <tbody>
            <AdminTableActionRow
              v-for="household in households"
              :key="household.id"
              @activate="$emit('open', household)"
            >
              <td class="directory-results__name">
                <div class="font-weight-medium">{{ adults(household) }}</div>
                <div v-if="children(household)" class="text-caption text-medium-emphasis">
                  {{ children(household) }}
                </div>
              </td>
              <td>{{ household.city || "—" }}</td>
              <td class="directory-results__name">
                <div v-for="(contact, index) in contacts(household)" :key="index">
                  {{ contact }}
                </div>
                <template v-if="contacts(household).length === 0">—</template>
              </td>
              <td>
                <AdminStatusBadge
                  :label="t(`directory.shown.${householdShown(household)}`)"
                  :tone="shownTones[householdShown(household)]"
                />
              </td>
            </AdminTableActionRow>
          </tbody>
        </v-table>
      </template>
      <template #mobile>
        <div>
          <AdminMobileRecord
            v-for="household in households"
            :key="household.id"
            @activate="$emit('open', household)"
          >
            <strong class="font-weight-medium">{{ adults(household) }}</strong>
            <span v-if="children(household)">{{ children(household) }}</span>
            <span v-if="household.city">{{ household.city }}</span>
            <template #trailing>
              <AdminStatusBadge
                :label="t(`directory.shown.${householdShown(household)}`)"
                :tone="shownTones[householdShown(household)]"
              />
            </template>
          </AdminMobileRecord>
        </div>
      </template>
    </AdminResponsiveTable>
    <AdminLoadMore :pages="pages" />
  </AdminDataState>
</template>

<style scoped>
.directory-results__name {
  min-width: 0;
  overflow-wrap: anywhere;
}
</style>
