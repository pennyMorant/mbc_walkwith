import { useConfirmAction } from "@/core/ui/use_confirm_action";

type UseLifePostConfirmActionsInput = {
  t: (key: string) => string;
  archive: () => void;
  deletePost: () => void;
};

export function useLifePostConfirmActions({
  t,
  archive,
  deletePost
}: UseLifePostConfirmActionsInput) {
  const confirm = useConfirmAction();

  function requestArchive() {
    confirm.ask({
      title: t("Archive life post?"),
      message: t("Archived life posts are hidden from the app."),
      confirmLabel: t("Archive"),
      color: "secondary",
      icon: "mdi-archive-outline",
      action: archive
    });
  }

  function requestDelete() {
    confirm.ask({
      title: t("Delete life post?"),
      message: t("This cannot be undone."),
      confirmLabel: t("Delete"),
      action: deletePost
    });
  }

  return { confirm, requestArchive, requestDelete };
}
