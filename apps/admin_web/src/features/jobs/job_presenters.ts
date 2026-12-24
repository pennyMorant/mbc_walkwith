import type { Job, JobStatus, JobType } from "@mbc/api-contracts";

import {
  codeLabel,
  codeLabelItems,
  codeLabelOrPhrase,
  type Translate
} from "@/core/i18n/code_labels";

export function jobTypeLabel(t: Translate, type: JobType) {
  return codeLabel(t, "jobLabel.type", type);
}

export function jobStatusLabel(t: Translate, status: JobStatus) {
  return codeLabel(t, "jobLabel.status", status);
}

/** Whether a failed job can retry by itself or needs a person. */
export function jobLifecycleLabel(t: Translate, state: string) {
  return codeLabel(t, "jobLabel.lifecycle", state);
}

export function jobCheckLabel(t: Translate, status: string) {
  return codeLabel(t, "jobLabel.check", status);
}

/**
 * What the job works on, by the name of its record type ("Sermon"). The
 * record's id stays in the job drawer, where it can be copied.
 */
export function jobResourceLabel(t: Translate, job: Pick<Job, "resourceType">) {
  return job.resourceType
    ? codeLabelOrPhrase(t, "resourceLabel", job.resourceType)
    : t("common.notSet");
}

export function jobStatusItems(t: Translate, statuses: ReadonlyArray<JobStatus | "">) {
  return codeLabelItems(t, "jobLabel.status", statuses, t("common.all"));
}

export function jobTypeItems(t: Translate, types: readonly JobType[]) {
  return codeLabelItems(t, "jobLabel.type", types, t("common.all"));
}
