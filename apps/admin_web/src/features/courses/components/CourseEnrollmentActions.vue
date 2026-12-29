<script setup lang="ts">
import type {
  CourseEnrollment,
  CourseEnrollmentStatus
} from "@mbc/api-contracts";

import { useI18n } from "@/core/i18n/i18n";
import AdminConfirmAction from "@/core/ui/AdminConfirmAction.vue";
import { useConfirmAction, withNames } from "@/core/ui/use_confirm_action";

const props = defineProps<{
  enrollment: CourseEnrollment;
  lessonCount: number;
  canManage: boolean;
  mutationPending: boolean;
  pendingEnrollmentId: string | null;
  pendingEnrollmentStatus: CourseEnrollmentStatus | null;
}>();

const emit = defineEmits<{
  advanceProgress: [];
  updateStatus: [status: CourseEnrollmentStatus];
}>();

const { t } = useI18n();
const confirm = useConfirmAction();

// Both end the enrollment: neither can be changed again.
function askCancel() {
  const name = props.enrollment.memberDisplayName;
  confirm.ask({
    title: withNames(t("confirm.enrollmentCancel.title"), { name }),
    message: t("confirm.enrollmentCancel.message"),
    confirmLabel: t("confirm.enrollmentCancel.action"),
    cancelLabel: t("confirm.keep"),
    icon: "mdi-account-remove-outline",
    action: () => emit("updateStatus", "cancelled")
  });
}

function askComplete() {
  const name = props.enrollment.memberDisplayName;
  confirm.ask({
    title: withNames(t("confirm.enrollmentComplete.title"), { name }),
    message: t("confirm.enrollmentComplete.message"),
    confirmLabel: t("Complete"),
    color: "primary",
    icon: "mdi-check-circle-outline",
    action: () => emit("updateStatus", "completed")
  });
}

function isPendingAction(status: CourseEnrollmentStatus | null) {
  return (
    props.mutationPending &&
    props.pendingEnrollmentId === props.enrollment.id &&
    props.pendingEnrollmentStatus === status
  );
}

function canAdvance() {
  return (
    props.enrollment.status === "enrolled" &&
    props.enrollment.completedLessonCount < props.lessonCount
  );
}

function canEnroll() {
  return ["submitted", "waitlisted"].includes(props.enrollment.status);
}

function canCancel() {
  return ["submitted", "enrolled", "waitlisted"].includes(
    props.enrollment.status
  );
}
</script>

<template>
  <div class="d-flex flex-wrap justify-end ga-1">
    <v-btn
      v-if="canManage && canAdvance()"
      size="small"
      variant="outlined"
      :disabled="mutationPending"
      :loading="isPendingAction(null)"
      @click="$emit('advanceProgress')"
    >
      {{ t("Progress +1") }}
    </v-btn>
    <v-btn
      v-if="canManage && canEnroll()"
      size="small"
      variant="outlined"
      :disabled="mutationPending"
      :loading="isPendingAction('enrolled')"
      @click="$emit('updateStatus', 'enrolled')"
    >
      {{ t("Enroll") }}
    </v-btn>
    <v-btn
      v-if="canManage && enrollment.status === 'submitted'"
      size="small"
      variant="text"
      :disabled="mutationPending"
      :loading="isPendingAction('waitlisted')"
      @click="$emit('updateStatus', 'waitlisted')"
    >
      {{ t("Waitlist") }}
    </v-btn>
    <v-btn
      v-if="canManage && enrollment.status === 'enrolled'"
      size="small"
      variant="text"
      :disabled="mutationPending"
      :loading="isPendingAction('completed')"
      @click="askComplete"
    >
      {{ t("Complete") }}
    </v-btn>
    <v-btn
      v-if="canManage && canCancel()"
      size="small"
      variant="text"
      :disabled="mutationPending"
      :loading="isPendingAction('cancelled')"
      @click="askCancel"
    >
      {{ t("confirm.enrollmentCancel.action") }}
    </v-btn>
    <AdminConfirmAction :confirm="confirm" />
  </div>
</template>
