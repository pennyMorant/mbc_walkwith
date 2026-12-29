<script setup lang="ts">
import type { MediaAsset } from "@mbc/api-contracts";

import { formatAdminDate } from "@/core/i18n/date_time";
import { useI18n } from "@/core/i18n/i18n";
import AdminResponsiveTable from "@/core/ui/AdminResponsiveTable.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";

import { mediaConsentTone, mediaLabel } from "../media_presenters";

defineProps<{
  assets: MediaAsset[];
  canManage: boolean;
}>();
const emit = defineEmits<{
  edit: [asset: MediaAsset];
}>();
const { locale, t } = useI18n();

function formatDate(value: string) {
  return formatAdminDate(value, locale.value);
}

function formatSize(sizeBytes: number) {
  const useMegabytes = sizeBytes >= 1024 * 1024;
  return new Intl.NumberFormat(locale.value, {
    style: "unit",
    unit: useMegabytes ? "megabyte" : "kilobyte",
    unitDisplay: "short",
    maximumFractionDigits: 1
  }).format(useMegabytes ? sizeBytes / (1024 * 1024) : sizeBytes / 1024);
}
</script>

<template>
  <AdminResponsiveTable>
    <template #desktop>
      <v-table hover>
        <thead>
          <tr>
            <th>{{ t("media.asset") }}</th>
            <th>{{ t("media.visibility") }}</th>
            <th>{{ t("media.consentStatus") }}</th>
            <th class="text-end">{{ t("media.size") }}</th>
            <th>{{ t("Updated") }}</th>
            <th class="text-end">{{ t("common.actions") }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="asset in assets" :key="asset.id">
            <td>
              <div class="asset-cell">
                <v-img
                  v-if="asset.url"
                  :src="asset.previewUrl ?? asset.url"
                  :alt="asset.altText"
                  width="64"
                  height="40"
                  cover
                  class="asset-thumbnail"
                />
                <div v-else class="asset-thumbnail asset-placeholder">
                  <v-icon icon="mdi-image-lock-outline" size="18" />
                </div>
                <div class="asset-copy">
                  <div class="font-weight-medium">
                    {{ asset.altText || asset.originalFileName }}
                  </div>
                  <div class="asset-meta">
                    {{ asset.originalFileName }}
                  </div>
                </div>
              </div>
            </td>
            <td>
              <v-chip size="small" variant="tonal">
                {{ mediaLabel(t, 'visibility', asset.visibility) }}
              </v-chip>
            </td>
            <td>
              <AdminStatusBadge
                :label="mediaLabel(t, 'consentStatus', asset.consentStatus)"
                :tone="mediaConsentTone(asset.consentStatus)"
              />
            </td>
            <td class="admin-num text-no-wrap">{{ formatSize(asset.sizeBytes) }}</td>
            <td class="admin-tabular text-no-wrap">{{ formatDate(asset.updatedAt) }}</td>
            <td class="text-end">
              <v-btn
                v-if="canManage"
                class="asset-action"
                icon="mdi-pencil-outline"
                size="small"
                variant="text"
                :aria-label="t('media.editTitle')"
                :title="t('media.editTitle')"
                @click="emit('edit', asset)"
              />
              <span v-else class="asset-empty">—</span>
            </td>
          </tr>
        </tbody>
      </v-table>
    </template>
    <template #mobile>
      <div>
        <component
          :is="canManage ? 'button' : 'div'"
          v-for="asset in assets"
          :key="asset.id"
          class="asset-record"
          :class="{ 'asset-record--interactive': canManage }"
          :type="canManage ? 'button' : undefined"
          @click="canManage && emit('edit', asset)"
        >
          <v-img
            v-if="asset.url"
            :src="asset.previewUrl ?? asset.url"
            :alt="asset.altText"
            width="64"
            height="48"
            cover
            class="asset-thumbnail"
          />
          <div v-else class="asset-thumbnail asset-placeholder mobile-thumbnail">
            <v-icon icon="mdi-image-lock-outline" size="18" />
          </div>
          <div class="asset-copy text-start">
            <div class="font-weight-medium">
              {{ asset.altText || asset.originalFileName }}
            </div>
            <div class="asset-meta mt-1">
              {{ formatSize(asset.sizeBytes) }} · {{ formatDate(asset.updatedAt) }}
            </div>
            <div class="d-flex flex-wrap align-center ga-2 mt-2">
              <AdminStatusBadge
                :label="mediaLabel(t, 'consentStatus', asset.consentStatus)"
                :tone="mediaConsentTone(asset.consentStatus)"
              />
              <v-chip size="x-small" variant="tonal">
                {{ mediaLabel(t, 'visibility', asset.visibility) }}
              </v-chip>
            </div>
          </div>
          <v-icon
            v-if="canManage"
            icon="mdi-chevron-right"
            size="16"
            class="asset-chevron"
            aria-hidden="true"
          />
        </component>
      </div>
    </template>
  </AdminResponsiveTable>
</template>

<style scoped>
.asset-cell {
  min-width: 260px;
  display: flex;
  align-items: center;
  gap: var(--mbc-space-md);
}

.asset-thumbnail {
  flex: 0 0 auto;
  overflow: hidden;
  border-radius: var(--mbc-radius-sm);
  background: var(--mbc-surface-subtle);
}

.asset-placeholder {
  width: 64px;
  height: 40px;
  display: grid;
  place-items: center;
  color: var(--mbc-text-3);
}

.asset-copy {
  min-width: 0;
  overflow-wrap: anywhere;
}

.asset-meta {
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-caption);
}

.asset-action {
  color: var(--mbc-text-2);
}

.asset-empty,
.asset-chevron {
  color: var(--mbc-text-3);
}

.asset-record {
  width: 100%;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: var(--mbc-space-md);
  border: 0;
  border-top: 1px solid var(--mbc-line);
  padding: var(--mbc-space-md) var(--mbc-space-lg);
  color: inherit;
  background: transparent;
  font: inherit;
}

.asset-record--interactive {
  cursor: pointer;
  transition: background-color var(--mbc-duration-fast) var(--mbc-ease-standard);
}

.asset-record--interactive:hover {
  background: var(--mbc-surface-hover);
}

.mobile-thumbnail {
  width: 64px;
  height: 48px;
}
</style>
