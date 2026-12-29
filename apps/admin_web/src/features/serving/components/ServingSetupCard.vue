<script setup lang="ts">
import type {
  ServingRole,
  ServingStatus,
  ServingTeam
} from "@mbc/api-contracts";
import { computed } from "vue";

import { useI18n } from "@/core/i18n/i18n";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import AdminPanelHeader from "@/core/ui/AdminPanelHeader.vue";
import ServingFeedbackAlerts from "./ServingFeedbackAlerts.vue";
import { servingLabelItems } from "../serving_presenters";

defineProps<{
  teams: ServingTeam[];
  roles: ServingRole[];
  errorMessage: string;
  refreshErrorMessage: string;
  commandErrorMessage: string;
  loading: boolean;
  canManage: boolean;
  updatePending: boolean;
}>();
const emit = defineEmits<{
  createTeam: [];
  createRole: [];
  retry: [];
  updateTeamStatus: [team: ServingTeam, status: ServingStatus];
  updateRoleStatus: [role: ServingRole, status: ServingStatus];
}>();

const { t } = useI18n();
const statusItems = computed(() =>
  servingLabelItems(t, "setupStatus", ["active", "paused", "archived"])
);

function updateTeamStatus(team: ServingTeam, status: ServingStatus | null) {
  if (status) emit("updateTeamStatus", team, status);
}

function updateRoleStatus(role: ServingRole, status: ServingStatus | null) {
  if (status) emit("updateRoleStatus", role, status);
}
</script>

<template>
  <v-card>
    <div class="px-4 pt-5 pb-3">
      <AdminPanelHeader :title="t('Teams and roles')" />
    </div>
    <ServingFeedbackAlerts
      :refresh-error-message="refreshErrorMessage"
      :command-error-message="commandErrorMessage"
      inset
      @retry="emit('retry')"
    />
    <AdminDataState
      :pending="loading"
      :error-message="errorMessage"
      :empty="false"
      empty-title=""
      :retry-label="t('common.refresh')"
      @retry="emit('retry')"
    >
      <section class="serving-setup__section">
        <div class="serving-setup__heading">
          <h3 class="serving-setup__label">{{ t("Team") }}</h3>
          <v-btn
            v-if="canManage"
            size="small"
            variant="outlined"
            prepend-icon="mdi-plus"
            @click="emit('createTeam')"
          >
            {{ t("Create team") }}
          </v-btn>
        </div>
        <p v-if="!loading && teams.length === 0" class="serving-setup__empty">
          {{ t("No serving teams yet.") }}
        </p>
        <ul v-else class="serving-setup__list">
          <li v-for="team in teams" :key="team.id" class="serving-setup__row">
            <div class="serving-setup__copy">
              <div class="font-weight-medium">{{ team.name }}</div>
            </div>
            <v-select
              :aria-label="t('Status')"
              :model-value="team.status"
              :items="statusItems"
              :disabled="!canManage || updatePending"
              density="compact"
              variant="outlined"
              hide-details
              class="serving-setup__status"
              @update:model-value="updateTeamStatus(team, $event)"
            />
          </li>
        </ul>
      </section>

      <section class="serving-setup__section">
        <div class="serving-setup__heading">
          <h3 class="serving-setup__label">{{ t("Role") }}</h3>
          <v-btn
            v-if="canManage"
            size="small"
            variant="outlined"
            prepend-icon="mdi-plus"
            @click="emit('createRole')"
          >
            {{ t("Create role") }}
          </v-btn>
        </div>
        <p v-if="!loading && roles.length === 0" class="serving-setup__empty">
          {{ t("No serving roles yet.") }}
        </p>
        <ul v-else class="serving-setup__list">
          <li v-for="role in roles" :key="role.id" class="serving-setup__row">
            <div class="serving-setup__copy">
              <div class="font-weight-medium">{{ role.name }}</div>
              <div class="serving-setup__meta">
                {{ teams.find((team) => team.id === role.teamId)?.name ?? "" }}
              </div>
            </div>
            <v-select
              :aria-label="t('Status')"
              :model-value="role.status"
              :items="statusItems"
              :disabled="!canManage || updatePending"
              density="compact"
              variant="outlined"
              hide-details
              class="serving-setup__status"
              @update:model-value="updateRoleStatus(role, $event)"
            />
          </li>
        </ul>
      </section>
    </AdminDataState>
  </v-card>
</template>

<style scoped>
/* Teams, then roles: each section has a small label beside its New button,
   and its rows to the panel's edge. */
.serving-setup__section + .serving-setup__section {
  border-top: 1px solid var(--mbc-line);
}

.serving-setup__heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--mbc-space-sm);
  padding: var(--mbc-space-md) var(--mbc-space-lg) var(--mbc-space-sm);
}

.serving-setup__label {
  margin: 0;
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-caption);
  font-weight: 600;
  line-height: var(--mbc-leading-caption);
}

.serving-setup__list {
  margin: 0;
  padding: 0 0 var(--mbc-space-sm);
  list-style: none;
}

.serving-setup__row {
  display: flex;
  min-width: 0;
  min-height: 48px;
  align-items: center;
  justify-content: space-between;
  gap: var(--mbc-space-md);
  padding: var(--mbc-space-sm) var(--mbc-space-lg);
  font-size: var(--mbc-size-table);
  line-height: var(--mbc-leading-table);
}

.serving-setup__row + .serving-setup__row {
  border-top: 1px solid var(--mbc-line);
}

.serving-setup__copy {
  min-width: 0;
}

.serving-setup__meta {
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-caption);
  line-height: var(--mbc-leading-caption);
}

.serving-setup__status {
  flex: 0 0 132px;
}

.serving-setup__empty {
  margin: 0;
  padding: var(--mbc-space-md) var(--mbc-space-lg);
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-table);
}
</style>
