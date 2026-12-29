import {
  type DirectoryImportPreview,
  directoryImportCsvLimit,
  directoryImportHeadings
} from "@mbc/api-contracts";
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { computed, ref } from "vue";

import { formatApiErrorMessage, isApiRequestError } from "@/core/api/api_errors";
import {
  importDirectory,
  previewDirectoryImport
} from "@/core/api/church_directory";
import { downloadTextFile } from "@/core/files/download_text_file";
import { type AppLocale, useI18n } from "@/core/i18n/i18n";
import { useAdminToast } from "@/core/ui/use_admin_toast";

import { readListText } from "../read_list_text";
import { directoryQueryKey } from "./use_directory_page";

/** A list from a spreadsheet: chosen, looked over, then added at once. */
export function useDirectoryImport() {
  const queryClient = useQueryClient();
  const { t, locale } = useI18n();
  const toast = useAdminToast();
  const dialog = ref(false);
  const fileName = ref("");
  const fileError = ref("");
  const csv = ref("");
  const importId = ref("");
  const preview = ref<DirectoryImportPreview | null>(null);
  /** The households to add, by their first line. */
  const chosen = ref<number[]>([]);
  let choice = 0;

  function reset() {
    choice += 1;
    fileName.value = "";
    fileError.value = "";
    csv.value = "";
    preview.value = null;
    chosen.value = [];
    previewMutation.reset();
    importMutation.reset();
  }

  function open() {
    reset();
    dialog.value = true;
  }

  const previewMutation = useMutation({
    mutationFn: ({ text }: { text: string; choice: number }) =>
      previewDirectoryImport(text),
    onSuccess: (found, sent) => {
      if (sent.choice !== choice) return;
      preview.value = found;
      importId.value = crypto.randomUUID();
      chosen.value =
        found.problems.length > 0
          ? []
          : found.households
              .filter((household) => household.sameAs.length === 0)
              .map((household) => household.line);
    }
  });

  async function choose(file: File) {
    reset();
    const current = choice;
    fileName.value = file.name;
    // Several bytes to a Chinese character; a larger file is no such list.
    const isTooLarge = file.size > directoryImportCsvLimit * 4;
    const bytes = await file.slice(0, directoryImportCsvLimit * 4).arrayBuffer();
    if (current !== choice) return;
    const text = readListText(bytes, locale.value, isTooLarge);
    const problem =
      text === null
        ? "directory.importNotCsv"
        : isTooLarge || text.length > directoryImportCsvLimit
          ? "directory.importProblem.too_many_rows"
          : text.trim()
            ? null
            : "directory.importProblem.no_rows";
    if (text === null || problem) {
      fileError.value = t(problem!);
      return;
    }
    csv.value = text;
    previewMutation.mutate({ text, choice: current });
  }

  const importMutation = useMutation({
    mutationFn: () => {
      const added = new Set(chosen.value);
      return importDirectory({
        csv: csv.value,
        importId: importId.value,
        skipLines: preview
          .value!.households.map((household) => household.line)
          .filter((line) => !added.has(line))
      });
    },
    onSuccess: async ({ personCount }) => {
      dialog.value = false;
      toast.success(
        t("directory.importDone").replace("{count}", String(personCount))
      );
      await queryClient.invalidateQueries({ queryKey: directoryQueryKey });
    },
    onError: (error) => {
      // Added before with another choice: the file is to be chosen again,
      // and then shows who is there already.
      if (!isApiRequestError(error) || !error.isSubmissionConflict) return;
      preview.value = null;
      chosen.value = [];
      fileError.value = t("directory.importRepeated");
      void queryClient.invalidateQueries({ queryKey: directoryQueryKey });
    }
  });

  function run() {
    if (chosen.value.length > 0 && !importMutation.isPending.value) {
      importMutation.mutate();
    }
  }

  return {
    choose,
    chosen,
    dialog,
    downloadTemplate: () =>
      downloadTextFile({
        content: directoryTemplate(locale.value),
        filename: `${t("nav.directory")}.csv`,
        contentType: "text/csv;charset=utf-8"
      }),
    errorMessage: computed(
      () =>
        fileError.value ||
        formatApiErrorMessage(
          previewMutation.error.value ?? importMutation.error.value,
          t
        )
    ),
    fileName,
    importing: importMutation.isPending,
    open,
    preview,
    reading: previewMutation.isPending,
    run
  };
}

/** The headings alone, marked as UTF-8 so that Excel shows Chinese. */
export function directoryTemplate(locale: AppLocale) {
  const at = { en: 0, es: 1, "zh-Hans": 2, "zh-Hant": 3 }[locale];
  const headings = Object.values(directoryImportHeadings).map(
    (names) => names[at]
  );
  return `\uFEFF${headings.join(",")}\r\n`;
}
