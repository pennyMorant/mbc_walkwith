import {
  isYoutubeChannelLink,
  type WorshipOverview,
  type WorshipSchedule,
  type WorshipService,
  youtubeVideoId
} from "@mbc/api-contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, reactive, ref, watch } from "vue";

import { formatApiErrorMessage } from "@/core/api/api_errors";
import {
  getWorship,
  saveWorshipSchedule,
  saveWorshipVideo
} from "@/core/api/worship";
import { useAdminAuthStore } from "@/core/auth/auth_store";
import { useI18n } from "@/core/i18n/i18n";
import { useAdminToast } from "@/core/ui/use_admin_toast";
import { useDrawerDirtyGuard } from "@/core/ui/use_drawer_dirty_guard";
import { useFormCheck } from "@/core/ui/use_form_check";

const queryKey = ["worship"] as const;

/**
 * The weekly service: its day and time, set once, and the video link of each
 * week. The two are saved on their own; what is edited in one stays while
 * the other is saved or the page reads again.
 */
export function useWorshipPage() {
  const queryClient = useQueryClient();
  const authStore = useAdminAuthStore();
  const { t } = useI18n();
  const toast = useAdminToast();

  const query = useQuery({ queryKey, queryFn: getWorship });
  // What the forms were filled from, which a save has to match.
  const schedule = ref<WorshipSchedule | null>(null);
  const services = ref<WorshipService[]>([]);
  const timeZone = ref("");
  const scheduleForm = reactive({
    weekday: 0,
    startTime: "",
    durationMinutes: 90,
    channelUrl: "",
    isShown: true
  });
  const links = reactive<Record<string, string>>({});
  const guard = useDrawerDirtyGuard({
    forms: { schedule: () => scheduleForm, links: () => links }
  });

  function fillSchedule(overview: WorshipOverview) {
    schedule.value = overview.schedule;
    Object.assign(scheduleForm, {
      weekday: overview.schedule?.weekday ?? 0,
      startTime: overview.schedule?.startTime ?? "",
      durationMinutes: overview.schedule?.durationMinutes ?? 90,
      channelUrl: overview.schedule?.channelUrl ?? "",
      isShown: overview.schedule?.isShown ?? true
    });
    guard.markClean("schedule");
  }

  function fillLinks(overview: WorshipOverview) {
    services.value = overview.services;
    for (const date of Object.keys(links)) delete links[date];
    for (const service of overview.services) links[service.date] = linkOf(service);
    guard.markClean("links");
  }

  /** The weeks at their new time, with the links still being edited. */
  function showTimes(overview: WorshipOverview) {
    services.value = services.value.map((service) => {
      const timed = overview.services.find(({ date }) => date === service.date);
      return timed
        ? { ...service, startsAt: timed.startsAt, endsAt: timed.endsAt }
        : service;
    });
  }

  watch(
    query.data,
    (overview) => {
      if (!overview) return;
      timeZone.value = overview.timeZone;
      if (!guard.isFormDirty("schedule")) fillSchedule(overview);
      if (!guard.isFormDirty("links")) fillLinks(overview);
    },
    { immediate: true }
  );

  const scheduleCheck = useFormCheck(() => ({
    startTime: scheduleForm.startTime ? null : t("worship.startTimeRequired"),
    durationMinutes:
      Number.isInteger(scheduleForm.durationMinutes) &&
      scheduleForm.durationMinutes >= 15 &&
      scheduleForm.durationMinutes <= 480
        ? null
        : t("worship.durationInvalid"),
    channelUrl:
      scheduleForm.channelUrl.trim() &&
      !isYoutubeChannelLink(scheduleForm.channelUrl.trim())
        ? t("worship.channelInvalid")
        : null
  }));
  const linksCheck = useFormCheck<string>(() => {
    const used = new Set<string>();
    return Object.fromEntries(
      services.value.map(({ date }) => {
        const link = links[date]?.trim() ?? "";
        const videoId = link && youtubeVideoId(link);
        const problem = !link
          ? null
          : !videoId
            ? t("worship.linkInvalid")
            : used.has(videoId)
              ? t("worship.linkRepeated")
              : null;
        if (videoId) used.add(videoId);
        return [date, problem];
      })
    );
  });
  // On another weekday the coming weeks are other days (the backend).
  const clearsLinks = computed(
    () =>
      schedule.value !== null &&
      schedule.value.weekday !== scheduleForm.weekday &&
      (guard.isFormDirty("links") ||
        services.value.slice(1).some((service) => service.youtubeVideoId))
  );

  const scheduleMutation = useMutation({
    mutationFn: () =>
      saveWorshipSchedule({
        expectedRevision: schedule.value?.revision ?? 0,
        ...scheduleForm,
        channelUrl: scheduleForm.channelUrl.trim() || null
      }),
    onSuccess: (overview) => {
      const sameDays = schedule.value?.weekday === overview.schedule?.weekday;
      fillSchedule(overview);
      if (sameDays) showTimes(overview);
      else fillLinks(overview);
      queryClient.setQueryData(queryKey, overview);
      toast.success(t("action.saved"));
    }
  });
  const linksMutation = useMutation({
    mutationFn: async () => {
      let overview: WorshipOverview | null = null;
      for (const service of changedServices()) {
        overview = await saveWorshipVideo(service.date, {
          expectedRevision: service.revision,
          videoUrl: links[service.date]!.trim() || null
        });
        // Trying again after a later one failed starts from this one saved.
        const saved = overview.services.find(({ date }) => date === service.date);
        if (saved) {
          services.value = services.value.map((item) =>
            item.date === saved.date ? saved : item
          );
        }
      }
      return overview;
    },
    onSuccess: (overview) => {
      if (overview) {
        fillLinks(overview);
        queryClient.setQueryData(queryKey, overview);
      }
      toast.success(t("action.saved"));
    }
  });

  function changedServices() {
    return services.value.filter(
      (service) =>
        (youtubeVideoId(links[service.date]!.trim()) ?? null) !==
        service.youtubeVideoId
    );
  }

  function saveSchedule() {
    if (scheduleCheck.check() && !scheduleMutation.isPending.value) {
      scheduleMutation.mutate();
    }
  }

  function saveLinks() {
    if (linksCheck.check() && !linksMutation.isPending.value) {
      linksMutation.mutate();
    }
  }

  /** The newest from the backend replaces what is edited here. */
  function reload() {
    guard.requestLeave(async () => {
      const { data, error } = await query.refetch();
      if (error || !data) return;
      fillSchedule(data);
      fillLinks(data);
      scheduleMutation.reset();
      linksMutation.reset();
      scheduleCheck.reset();
      linksCheck.reset();
    });
  }

  return {
    canManage: computed(() => authStore.can("worship:manage")),
    clearsLinks,
    errorMessage: computed(() =>
      query.data.value ? "" : formatApiErrorMessage(query.error.value, t)
    ),
    guard,
    links,
    linksError: computed(() =>
      formatApiErrorMessage(linksMutation.error.value, t)
    ),
    linksErrors: linksCheck.errors,
    query,
    reload,
    saveLinks,
    saveSchedule,
    savingLinks: linksMutation.isPending,
    savingSchedule: scheduleMutation.isPending,
    schedule,
    scheduleError: computed(() =>
      formatApiErrorMessage(scheduleMutation.error.value, t)
    ),
    scheduleErrors: scheduleCheck.errors,
    scheduleForm,
    services,
    timeZone
  };
}

function linkOf(service: WorshipService) {
  return service.youtubeVideoId
    ? `https://youtu.be/${service.youtubeVideoId}`
    : "";
}
