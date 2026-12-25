import type { Course } from "@mbc/api-contracts";
import { computed, reactive, type Ref } from "vue";

import { useCommandFailure } from "@/core/ui/use_command_failure";

export type CourseMutationContext = {
  courseId: string | null;
  generation: number;
  operationId: number;
  scope: CourseMutationScope;
};

export type CourseMutationScope =
  | "course"
  | "lesson-create"
  | "lesson-status"
  | "enrollment";

export function useCourseMutationFeedback(
  selectedCourse: Ref<Course | null>,
  t: (key: string) => string,
  /** Whether the form a command was sent from is open. */
  isOnScreen: (scope: CourseMutationScope) => boolean = () => true
) {
  const reportFailure = useCommandFailure(t);
  const errorMessages = reactive<Record<CourseMutationScope, string>>({
    course: "",
    "lesson-create": "",
    "lesson-status": "",
    enrollment: ""
  });
  const operationIds = new Map<CourseMutationScope, number>();
  let generation = 0;

  function begin(scope: CourseMutationScope): CourseMutationContext {
    errorMessages[scope] = "";
    const operationId = (operationIds.get(scope) ?? 0) + 1;
    operationIds.set(scope, operationId);
    return {
      courseId: selectedCourse.value?.id ?? null,
      generation,
      operationId,
      scope
    };
  }

  function isCurrent(context?: CourseMutationContext) {
    return (
      context?.generation === generation &&
      context.operationId === operationIds.get(context.scope) &&
      context.courseId === (selectedCourse.value?.id ?? null)
    );
  }

  function capture(
    error: unknown,
    _variables: unknown,
    context: CourseMutationContext | undefined
  ) {
    if (!context) return;
    reportFailure(
      error,
      isCurrent(context) && isOnScreen(context.scope),
      (message) => (errorMessages[context.scope] = message)
    );
  }

  /** Forgets an error shown earlier; a command still running reports as usual. */
  function clear(scope: CourseMutationScope) {
    errorMessages[scope] = "";
  }

  function reset() {
    generation += 1;
    for (const scope of Object.keys(errorMessages) as CourseMutationScope[]) {
      errorMessages[scope] = "";
    }
  }

  function messageFor(...scopes: CourseMutationScope[]) {
    return computed(() => {
      for (const scope of scopes) {
        if (errorMessages[scope]) return errorMessages[scope];
      }
      return "";
    });
  }

  return { begin, capture, clear, isCurrent, messageFor, reset };
}
