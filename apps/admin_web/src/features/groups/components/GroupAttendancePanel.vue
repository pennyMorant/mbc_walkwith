<script setup lang="ts">
import type { GroupAttendance, GroupMeeting } from "@mbc/api-contracts";

import { formatAdminCalendarDate } from "@/core/i18n/date_time";
import { useI18n } from "@/core/i18n/i18n";
import type { ListPages } from "@/core/query/use_paged_list_query";
import AdminLoadMore from "@/core/ui/AdminLoadMore.vue";
import AdminSection from "@/core/ui/AdminSection.vue";

import GroupPanelState from "./GroupPanelState.vue";

/** Tick who was there, for the whole group, and save once. */
defineProps<{
  date: string;
  members: GroupAttendance["members"];
  present: string[];
  meetings: GroupMeeting[];
  meetingPages: ListPages;
  pending: boolean;
  errorMessage: string;
  refreshErrorMessage: string;
  commandErrorMessage: string;
  saving: boolean;
  canManage: boolean;
}>();
const emit = defineEmits<{
  retry: [];
  openDate: [date: string];
  toggle: [userId: string];
  toggleAll: [];
  save: [];
}>();

const { locale, t } = useI18n();
</script>

<template>
  <GroupPanelState
    :pending="pending"
    :error-message="errorMessage"
    :refresh-error-message="refreshErrorMessage"
    :command-error-message="commandErrorMessage"
    @retry="emit('retry')"
  >
    <div class="pa-4">
      <v-text-field
        :model-value="date"
        :label="t('Meeting date')"
        type="date"
        density="comfortable"
        variant="outlined"
        hide-details
        :disabled="saving"
        @update:model-value="$event && emit('openDate', $event)"
      />
      <p v-if="members.length === 0" class="group-attendance__empty">
        {{ t("groups.attendanceNoMembers") }}
      </p>
      <template v-else>
        <v-checkbox
          v-if="canManage"
          class="mt-2"
          :model-value="present.length === members.length"
          :indeterminate="present.length > 0 && present.length < members.length"
          :label="t('groups.attendanceAll')"
          :disabled="saving"
          density="compact"
          hide-details
          @update:model-value="emit('toggleAll')"
        />
        <ul class="group-attendance">
          <li v-for="member in members" :key="member.userId">
            <v-checkbox
              :model-value="present.includes(member.userId)"
              :label="member.displayName"
              :disabled="!canManage || saving"
              density="compact"
              hide-details
              @update:model-value="emit('toggle', member.userId)"
            />
            <span class="group-attendance__state" aria-hidden="true">
              {{ t(present.includes(member.userId) ? "groups.present" : "groups.absent") }}
            </span>
          </li>
        </ul>
        <div class="d-flex align-center justify-space-between mt-4">
          <span class="group-attendance__state admin-tabular">
            {{ t("groups.present") }} {{ present.length }} / {{ members.length }}
          </span>
          <v-btn v-if="canManage" color="primary" :loading="saving" @click="emit('save')">
            {{ t("groups.saveAttendance") }}
          </v-btn>
        </div>
      </template>

      <AdminSection
        v-if="meetings.length"
        class="mt-6"
        :level="3"
        :title="t('groups.pastMeetings')"
      >
        <ul class="group-attendance">
          <li v-for="meeting in meetings" :key="meeting.date">
            <v-btn
              variant="text"
              size="small"
              :active="meeting.date === date"
              :disabled="saving"
              @click="emit('openDate', meeting.date)"
            >
              {{ formatAdminCalendarDate(meeting.date, locale) }}
            </v-btn>
            <span class="group-attendance__state admin-tabular">
              {{ t("groups.present") }} {{ meeting.presentCount }} / {{ meeting.memberCount }}
            </span>
          </li>
        </ul>
        <AdminLoadMore :pages="meetingPages" />
      </AdminSection>
    </div>
  </GroupPanelState>
</template>

<style scoped>
.group-attendance {
  margin: 0;
  padding: 0;
  list-style: none;
}

.group-attendance li {
  display: flex;
  min-height: 44px;
  align-items: center;
  justify-content: space-between;
  gap: var(--mbc-space-md);
  border-bottom: 1px solid var(--mbc-line);
}

.group-attendance__state,
.group-attendance__empty {
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-table);
}

.group-attendance__empty {
  margin: var(--mbc-space-lg) 0 0;
}
</style>
