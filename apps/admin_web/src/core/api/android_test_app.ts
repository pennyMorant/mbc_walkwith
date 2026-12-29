import {
  adminAndroidTestAppResponseSchema,
  type PublicAndroidTestApp
} from "@mbc/api-contracts";

import { apiClient } from "./client";

const path = "/admin/android-test-app";

/** The Android test version the website offers. */
export async function getAndroidTestApp(): Promise<PublicAndroidTestApp | null> {
  return (await apiClient.getData(path, adminAndroidTestAppResponseSchema)).release;
}

export async function publishAndroidTestApp(
  file: File
): Promise<PublicAndroidTestApp | null> {
  return (
    await apiClient.uploadBinaryData(path, file, adminAndroidTestAppResponseSchema)
  ).release;
}

/** The website offers none any more. */
export async function withdrawAndroidTestApp(): Promise<void> {
  await apiClient.delete(path);
}
