<script setup lang="ts">
import type { LifePost } from "@mbc/api-contracts";
import { useQuery } from "@tanstack/vue-query";
import { computed, ref } from "vue";

import { formatApiErrorMessage } from "@/core/api/api_errors";
import { getEventRecap } from "@/core/api/event_recaps";
import { useAdminAuthStore } from "@/core/auth/auth_store";
import { useI18n } from "@/core/i18n/i18n";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import AdminPanelHeader from "@/core/ui/AdminPanelHeader.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";
import { useAdminToast } from "@/core/ui/use_admin_toast";

import { eventRecapQueryKey } from "../event_recap_query";
import EventRecapDialog from "./EventRecapDialog.vue";

// What the website shows of an event afterwards, in the event's editor.
const props = defineProps<{ post: LifePost }>();
const { t } = useI18n();
const authStore = useAdminAuthStore();
const toast = useAdminToast();
const open = ref(false);
const query = useQuery({
  queryKey: computed(() => eventRecapQueryKey(props.post.id)),
  queryFn: () => getEventRecap(props.post.id)
});
const recap = computed(() => query.data.value ?? null);
const onWebsite = computed(
  () => props.post.status === "published" && props.post.visibility === "public"
);

/** Opens on the newest recap: another admin may have changed it. */
async function edit() {
  const { isSuccess, error } = await query.refetch();
  if (isSuccess) open.value = true;
  else toast.error(formatApiErrorMessage(error, t));
}
</script>

<template>
  <v-card class="mt-4 pa-4">
    <AdminPanelHeader :title="t('eventRecap.title')">
      <template #actions>
        <AdminStatusBadge
          v-if="recap"
          :label="t(recap.status === 'published' ? 'eventRecap.statusPublished' : 'eventRecap.statusDraft')"
          :tone="recap.status === 'published' ? 'success' : 'neutral'"
        />
      </template>
    </AdminPanelHeader>
    <AdminDataState
      :pending="query.isPending.value"
      :error-message="recap ? '' : formatApiErrorMessage(query.error.value, t)"
      :empty="false"
      empty-title=""
      :retry-label="t('common.refresh')"
      @retry="query.refetch()"
    >
      <p class="text-body-2 text-medium-emphasis mt-2 mb-3">
        {{
          recap
            ? t("eventRecap.summary").replace("{count}", String(recap.photos.length))
            : t("eventRecap.intro")
        }}
      </p>
      <p v-if="!onWebsite" class="text-body-2 mb-3">
        {{ t("eventRecap.eventNotPublic") }}
      </p>
      <v-btn
        v-if="recap || authStore.can('life_posts:update')"
        variant="outlined"
        prepend-icon="mdi-image-multiple-outline"
        :loading="query.isFetching.value"
        @click="edit"
      >
        {{ t(recap ? "eventRecap.open" : "eventRecap.create") }}
      </v-btn>
    </AdminDataState>
    <EventRecapDialog v-if="open" v-model="open" :post="post" :recap="recap" />
  </v-card>
</template>
