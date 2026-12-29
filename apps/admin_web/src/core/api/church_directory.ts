import {
  directoryDeletedSchema,
  type DirectoryHousehold,
  type DirectoryHouseholdContent,
  directoryHouseholdSaveRequestSchema,
  directoryHouseholdSchema,
  type DirectoryImportPreview,
  directoryImportPreviewSchema,
  type DirectoryImportRequest,
  type DirectoryImportResult,
  directoryImportResultSchema,
  type DirectoryOverview,
  directoryOverviewSchema
} from "@mbc/api-contracts";

import { prepareImage } from "../media/prepare_image";
import { apiClient } from "./client";
import { pathSegment } from "./path_segments";

/** The longest side of a directory photo: a phone's width, seen up close. */
const photoSide = 1200;

export function getDirectory(): Promise<DirectoryOverview> {
  return apiClient.getData("/admin/directory", directoryOverviewSchema);
}

export function saveDirectoryHousehold(
  id: string,
  expectedRevision: number,
  household: DirectoryHouseholdContent
): Promise<DirectoryHousehold> {
  return apiClient.putData(
    householdPath(id),
    directoryHouseholdSaveRequestSchema.parse({ expectedRevision, household }),
    directoryHouseholdSchema
  );
}

export function deleteDirectoryHousehold(id: string, expectedRevision: number) {
  return apiClient.deleteData(
    `${householdPath(id)}?expectedRevision=${expectedRevision}`,
    directoryDeletedSchema
  );
}

/** The family's photo, or with `personId` that person's. */
export async function uploadDirectoryPhoto(
  id: string,
  personId: string | null,
  file: File
): Promise<DirectoryHousehold> {
  const image = await prepareImage(file, { side: photoSide, preview: false });
  return apiClient.uploadBinaryData(
    photoPath(id, personId),
    image.file,
    directoryHouseholdSchema
  );
}

export function deleteDirectoryPhoto(id: string, personId: string | null) {
  return apiClient.deleteData(photoPath(id, personId), directoryHouseholdSchema);
}

/** Photos are private: read with the admin's sign-in, not by an address. */
export function getDirectoryPhoto(photoId: string): Promise<Blob> {
  return apiClient.getBlob(`/admin/directory/photos/${pathSegment(photoId)}`);
}

export function linkDirectoryAccount(
  personId: string,
  memberId: string | null
): Promise<DirectoryHousehold> {
  return apiClient.putData(
    `/admin/directory/people/${pathSegment(personId)}/account`,
    { memberId },
    directoryHouseholdSchema
  );
}

export function previewDirectoryImport(
  csv: string
): Promise<DirectoryImportPreview> {
  return apiClient.postData(
    "/admin/directory/import/preview",
    { csv },
    directoryImportPreviewSchema
  );
}

export function importDirectory(
  input: DirectoryImportRequest
): Promise<DirectoryImportResult> {
  return apiClient.postData(
    "/admin/directory/import",
    input,
    directoryImportResultSchema
  );
}

function householdPath(id: string) {
  return `/admin/directory/households/${pathSegment(id)}`;
}

function photoPath(id: string, personId: string | null) {
  const path = `${householdPath(id)}/photo`;
  return personId ? `${path}?personId=${pathSegment(personId)}` : path;
}
