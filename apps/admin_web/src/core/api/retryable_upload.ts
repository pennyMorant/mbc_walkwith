import { isApiRequestError } from "./api_errors";

/**
 * Makes sending the same image again safe. An upload has no form to keep a
 * `clientRequestId`: choosing the file is the submission. So the id of an
 * upload that failed stays with that file (and its alt text), and choosing
 * the file again sends the same id, for which the backend answers with the
 * image a lost answer already saved. An upload that succeeded, or whose id
 * was refused because it saved another file, gives the next one a new id.
 */
export function retryableUpload<T>(
  send: (
    file: File,
    clientRequestId: string,
    altText: string
  ) => Promise<T>
): (file: File, altText?: string) => Promise<T> {
  const unanswered = new Map<string, string>();
  return async (file, altText = "") => {
    const upload = JSON.stringify([
      file.name,
      file.type,
      file.size,
      file.lastModified,
      altText
    ]);
    const clientRequestId = unanswered.get(upload) ?? crypto.randomUUID();
    unanswered.set(upload, clientRequestId);
    try {
      const result = await send(file, clientRequestId, altText);
      unanswered.delete(upload);
      return result;
    } catch (error) {
      if (isApiRequestError(error) && error.isSubmissionConflict) {
        unanswered.delete(upload);
      }
      throw error;
    }
  };
}
