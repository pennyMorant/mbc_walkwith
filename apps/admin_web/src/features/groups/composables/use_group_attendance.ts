import type { GroupMeeting, MinistryGroup } from "@mbc/api-contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, ref, watch, type ComputedRef, type Ref } from "vue";

import {
  getGroupAttendance,
  listGroupMeetings,
  saveGroupAttendance
} from "@/core/api/group_activity";
import { usePagedListQuery } from "@/core/query/use_paged_list_query";

import { todayDateInput } from "../group_workspace_models";
import type { GroupMutationFeedback } from "./use_group_mutation_feedback";

type AttendanceIntent = {
  groupId: string;
  date: string;
  presentUserIds: string[];
};

/**
 * One meeting's attendance for the whole group: everyone is listed, whoever
 * was there is ticked, and it is saved once.
 */
export function useGroupAttendance(input: {
  selectedGroup: Ref<MinistryGroup | null>;
  canManage: ComputedRef<boolean>;
  feedback: GroupMutationFeedback;
  t: (key: string) => string;
}) {
  const queryClient = useQueryClient();
  const groupId = computed(() => input.selectedGroup.value?.id ?? null);
  const date = ref(todayDateInput());
  const present = ref<string[]>([]);

  const attendanceQuery = useQuery({
    queryKey: computed(() => ["group-attendance", groupId.value, date.value]),
    enabled: computed(() => Boolean(groupId.value)),
    queryFn: ({ queryKey }) =>
      getGroupAttendance(queryKey[1] as string, queryKey[2] as string)
  });
  const attendance = computed(() => attendanceQuery.data.value ?? null);
  const members = computed(() => attendance.value?.members ?? []);
  const savedPresent = computed(() =>
    members.value.filter((member) => member.present).map((member) => member.userId)
  );
  const changed = ref(false);
  // Ticks being made stay when the list loads again.
  watch(
    savedPresent,
    (saved) => {
      if (changed.value) {
        const listed = new Set(members.value.map((member) => member.userId));
        present.value = present.value.filter((userId) => listed.has(userId));
      } else {
        present.value = [...saved];
      }
    },
    { immediate: true }
  );
  const {
    query: meetingsQuery,
    rows: meetings,
    pages: meetingPages
  } = usePagedListQuery({
    queryKey: () => ["group-meetings", groupId.value] as const,
    enabled: () => Boolean(groupId.value),
    readPage: async ([, id], cursor) => {
      const page = await listGroupMeetings(id!, cursor);
      return {
        ...page,
        items: page.items.map((meeting: GroupMeeting) => ({
          id: meeting.date,
          ...meeting
        }))
      };
    }
  });

  const saveMutation = useMutation({
    onMutate: (intent: AttendanceIntent) =>
      input.feedback.begin("attendance-save", intent.groupId),
    mutationFn: ({ groupId: id, date: day, presentUserIds }: AttendanceIntent) => {
      if (!input.canManage.value) {
        throw new Error(input.t("Group manage access required"));
      }
      return saveGroupAttendance(id, day, { presentUserIds });
    },
    onSuccess: async (saved, intent, context) => {
      if (groupId.value === intent.groupId && date.value === intent.date) {
        changed.value = false;
      }
      queryClient.setQueryData(
        ["group-attendance", intent.groupId, intent.date],
        saved
      );
      input.feedback.succeed(context, input.t("Attendance saved."));
      await queryClient.invalidateQueries({ queryKey: ["group-meetings"] });
    },
    onError: (error, variables, context) =>
      input.feedback.capture(error, variables, context)
  });

  function setPresent(userIds: string[]) {
    present.value = userIds;
    changed.value = true;
  }

  function toggle(userId: string) {
    setPresent(
      present.value.includes(userId)
        ? present.value.filter((id) => id !== userId)
        : [...present.value, userId]
    );
  }

  function toggleAll() {
    const everyone = members.value.map((member) => member.userId);
    setPresent(present.value.length === everyone.length ? [] : everyone);
  }

  /** Opens a meeting; ticks not saved are gone. */
  function openDate(day: string) {
    changed.value = false;
    date.value = day;
    present.value = [...savedPresent.value];
  }

  function save() {
    if (
      !groupId.value ||
      !input.canManage.value ||
      !attendance.value ||
      saveMutation.isPending.value
    ) {
      return;
    }
    saveMutation.mutate({
      groupId: groupId.value,
      date: date.value,
      presentUserIds: [...present.value]
    });
  }

  return {
    attendanceQuery,
    changed,
    date,
    meetingPages,
    meetings,
    meetingsQuery,
    members,
    openDate,
    present,
    save,
    savePending: computed(() => saveMutation.isPending.value),
    toggle,
    toggleAll
  };
}
