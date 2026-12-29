import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed } from "vue";

import {
  getAndroidTestApp,
  publishAndroidTestApp,
  withdrawAndroidTestApp
} from "@/core/api/android_test_app";
import { formatApiErrorMessage } from "@/core/api/api_errors";
import { useI18n } from "@/core/i18n/i18n";
import { useAdminToast } from "@/core/ui/use_admin_toast";

const queryKey = ["android-test-app"];

export function useAndroidTestApp() {
  const queryClient = useQueryClient();
  const toast = useAdminToast();
  const { t } = useI18n();

  const query = useQuery({ queryKey, queryFn: getAndroidTestApp });
  const publish = useMutation({
    mutationFn: publishAndroidTestApp,
    onMutate: (): void => withdraw.reset(),
    onSuccess: (release) => {
      queryClient.setQueryData(queryKey, release);
      toast.success(t("settings.testApp.published"));
    }
  });
  const withdraw = useMutation({
    mutationFn: withdrawAndroidTestApp,
    onMutate: (): void => publish.reset(),
    onSuccess: () => {
      queryClient.setQueryData(queryKey, null);
      toast.success(t("settings.testApp.withdrawn"));
    }
  });

  const errorMessage = computed(() => {
    const error =
      publish.error.value ?? withdraw.error.value ?? query.error.value;
    return error ? formatApiErrorMessage(error, t) : "";
  });
  return { query, publish, withdraw, errorMessage };
}
