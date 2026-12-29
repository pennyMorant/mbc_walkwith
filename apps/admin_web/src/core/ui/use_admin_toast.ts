import { readonly, ref } from "vue";

export type AdminToastTone = "success" | "info" | "warning" | "error";

export interface AdminToastState {
  id: number;
  open: boolean;
  message: string;
  tone: AdminToastTone;
  timeout: number;
}

let nextToastId = 0;

const state = ref<AdminToastState>({
  id: 0,
  open: false,
  message: "",
  tone: "success",
  timeout: 2600
});

function show(
  message: string,
  tone: AdminToastTone = "success",
  timeout = 2600
) {
  if (!message) return;
  nextToastId += 1;
  state.value = { id: nextToastId, open: true, message, tone, timeout };
}

function dismiss() {
  state.value = { ...state.value, open: false };
}

export function useAdminToast() {
  return {
    state: readonly(state),
    show,
    dismiss,
    success: (message: string, timeout = 2600) => show(message, "success", timeout),
    info: (message: string, timeout = 2600) => show(message, "info", timeout),
    warning: (message: string, timeout = 3200) => show(message, "warning", timeout),
    error: (message: string, timeout = 3600) => show(message, "error", timeout)
  };
}
