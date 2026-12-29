import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { readFile } from "node:fs/promises";
import { basename } from "node:path";

import {
  publicAndroidTestAppSchema,
  type PublicAndroidTestApp
} from "@mbc/api-contracts";

import type { AppConfig } from "../../config/env.js";
import { androidTestAppSettingKey } from "../settings/internal_settings.js";
import type { SettingsRepository } from "../settings/settings.repository.js";
import { settingUpdateAudit } from "../settings/settings_audit.js";

const uploadTimeoutMs = 10 * 60_000;
const publicAddressTimeoutMs = 30_000;
// walkwith-1.0.0-2.apk: the version, then the build number, which rises with
// every file. `tool/build_test_apk.sh` of the App repository names it so.
const fileNamePattern = /^walkwith-(\d+\.\d+\.\d+)-(\d+)\.apk$/;
const zipSignature = Buffer.from([0x50, 0x4b, 0x03, 0x04]);

/** Stores a file of the public bucket and returns its public address. */
export type PublicFileStore = (key: string, content: Buffer) => Promise<string>;

/**
 * Puts an Android test version on the public site: stores the file in the
 * public bucket, opens it as a visitor does, and only then names it in the
 * setting the site reads. Each build has an address of its own, because the
 * network in front of the bucket keeps copies of these files.
 */
export async function publishAndroidApp(
  path: string,
  settings: Pick<SettingsRepository, "getByKey" | "update">,
  store: PublicFileStore,
  open: typeof fetch = fetch
): Promise<PublicAndroidTestApp> {
  const name = basename(path);
  const [, version, build] = fileNamePattern.exec(name) ?? [];
  if (!version || !build) {
    throw new Error(
      `"${name}" is not named like walkwith-1.0.0-2.apk (version, build number).`
    );
  }
  const present = publicAndroidTestAppSchema.safeParse(
    (await settings.getByKey(androidTestAppSettingKey))?.value
  ).data;
  const presentBuild = Number(/-(\d+)\.apk$/.exec(present?.url ?? "")?.[1] ?? 0);
  if (Number(build) <= presentBuild) {
    throw new Error(
      `Build ${build} is not newer than the published build ${presentBuild}; phones would refuse it.`
    );
  }
  const content = await readFile(path);
  if (!content.subarray(0, zipSignature.length).equals(zipSignature)) {
    throw new Error(`"${name}" is not an Android app file.`);
  }

  const url = await store(`app/${name}`, content);
  const answer = await open(url, {
    method: "HEAD",
    signal: AbortSignal.timeout(publicAddressTimeoutMs)
  });
  const size = Number(answer.headers.get("content-length") ?? content.length);
  if (!answer.ok || size !== content.length) {
    throw new Error(
      `${url} does not give the file (HTTP ${answer.status}). The site still shows the version before.`
    );
  }

  const release = { version, sizeBytes: content.length, url };
  await settings.update(androidTestAppSettingKey, { value: release }, (change) =>
    settingUpdateAudit(null, change)
  );
  return release;
}

export function publicBucketStore(config: AppConfig): PublicFileStore {
  const { s3Endpoint, s3Bucket, s3AccessKeyId, s3SecretAccessKey } = config;
  const publicBaseUrl = config.mediaPublicBaseUrl?.replace(/\/$/, "");
  if (
    !s3Endpoint ||
    !s3Bucket ||
    !s3AccessKeyId ||
    !s3SecretAccessKey ||
    !publicBaseUrl
  ) {
    throw new Error("The storage is not set. Run: mbcwalkwith storage");
  }
  const client = new S3Client({
    endpoint: s3Endpoint,
    region: config.s3Region,
    forcePathStyle: config.s3ForcePathStyle,
    credentials: {
      accessKeyId: s3AccessKeyId,
      secretAccessKey: s3SecretAccessKey
    }
  });
  return async (key, content) => {
    await client.send(
      new PutObjectCommand({
        Bucket: s3Bucket,
        Key: key,
        Body: content,
        ContentLength: content.length,
        ContentType: "application/vnd.android.package-archive",
        ContentDisposition: `attachment; filename="${basename(key)}"`,
        CacheControl: "public, max-age=31536000, immutable"
      }),
      { abortSignal: AbortSignal.timeout(uploadTimeoutMs) }
    );
    return `${publicBaseUrl}/${key}`;
  };
}
