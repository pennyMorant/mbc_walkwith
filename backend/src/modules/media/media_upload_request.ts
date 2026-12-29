import type { MediaAssetUploadMetadata } from "@mbc/api-contracts";
import { createHash } from "node:crypto";

import {
  clientRequest,
  type ClientRequest
} from "../../shared/idempotency/client_request.js";

/**
 * The upload's id with the hash of what it asks for: the file, as a hash of
 * its bytes with its name and type, and the asset's details.
 */
export function mediaUploadClientRequest(
  upload: MediaAssetUploadMetadata & {
    fileName: string;
    mimeType: string;
    buffer: Buffer;
  }
): ClientRequest {
  return clientRequest(upload.clientRequestId, {
    contentHash: createHash("sha256").update(upload.buffer).digest("hex"),
    fileName: upload.fileName,
    mimeType: upload.mimeType,
    previewBytes: upload.previewBytes,
    kind: upload.kind,
    visibility: upload.visibility,
    consentStatus: upload.consentStatus,
    altText: upload.altText,
    caption: upload.caption,
    copyrightSource: upload.copyrightSource
  });
}
