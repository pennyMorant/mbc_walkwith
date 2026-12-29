import { appSettingListResponseSchema } from "@mbc/api-contracts";
import { useQuery } from "@tanstack/vue-query";
import { computed } from "vue";

import { apiClient } from "@/core/api/client";
import { useI18n } from "@/core/i18n/i18n";

/**
 * The church's name as its settings hold it, also before signing in. Until it
 * is read, or without one, the product's.
 */
export function useChurchName() {
  const { t } = useI18n();
  const query = useQuery({
    // Under "settings", so saving a setting reads it again.
    queryKey: ["settings", "church-name"],
    queryFn: async () => {
      const { items } = await apiClient.getData(
        "/settings/public?category=church",
        appSettingListResponseSchema
      );
      const name = items.find(({ key }) => key === "church.name")?.value;
      return typeof name === "string" ? name.trim() : "";
    },
    staleTime: 5 * 60_000
  });
  return computed(() => query.data.value || t("app.brand"));
}
