import { createHash } from "node:crypto";

import type { PublicAndroidTestApp } from "@mbc/api-contracts";

import { androidTestAppSettingKey } from "../settings/internal_settings.js";
import type { SettingsRepository } from "../settings/settings.repository.js";
import { settingUpdateAudit } from "../settings/settings_audit.js";
import {
  androidAppFileInvalid,
  androidAppNameInvalid,
  androidAppNotNewer,
  androidAppNotStored
} from "./android_app_errors.js";
import {
  androidAppRecord,
  mayFollow,
  offeredAndroidApp,
  type AndroidAppRecord
} from "./android_app_record.js";
import type { PublicFileStore } from "./public_file_store.js";

const publicAddressTimeoutMs = 30_000;
// walkwith-1.0.0-2.apk: the version, then the build number, which rises with
// every file. The App repository's build names it so.
const fileNamePattern = /^walkwith-(\d+\.\d+\.\d+)-(\d+)\.apk$/;
const zipSignature = Buffer.from([0x50, 0x4b, 0x03, 0x04]);

/**
 * The Android test version the public site offers: an owner uploads it in the
 * settings, or `mbcwalkwith publish-app` does on the server.
 */
export class AndroidAppService {
  constructor(
    private readonly settings: Pick<SettingsRepository, "getByKey" | "change">,
    /** Made when it is needed: a backend without the storage still starts. */
    private readonly fileStore: () => PublicFileStore,
    private readonly open: typeof fetch = fetch
  ) {}

  async current(): Promise<PublicAndroidTestApp | null> {
    return offeredAndroidApp(await this.stored());
  }

  /**
   * Stores the file in the public bucket, opens it as a visitor does, and only
   * then names it in the setting the site reads. Its address carries a part of
   * its content's hash: the network in front of the bucket keeps copies of
   * these files, so another content needs another address.
   */
  async publish(
    file: { name: string; content: Buffer },
    actorUserId: string | null
  ): Promise<PublicAndroidTestApp> {
    const { name, content } = file;
    const [, version, buildText] = fileNamePattern.exec(name) ?? [];
    if (!version || !buildText) {
      throw androidAppNameInvalid(name);
    }
    const build = Number(buildText);
    // Before minutes of upload, and once more when it is done.
    assertMayFollow(build, androidAppRecord(await this.stored()));
    if (!content.subarray(0, zipSignature.length).equals(zipSignature)) {
      throw androidAppFileInvalid(name);
    }

    const hash = createHash("sha256").update(content).digest("hex").slice(0, 12);
    const url = await this.store(`app/${hash}/${name}`, content);
    const record: AndroidAppRecord = {
      version,
      build,
      sizeBytes: content.length,
      url,
      withdrawn: false
    };
    await this.settings.change(androidTestAppSettingKey, (before) => {
      // Another upload may have finished meanwhile.
      assertMayFollow(build, androidAppRecord(before.value));
      return {
        value: record,
        audit: (change) => settingUpdateAudit(actorUserId, change)
      };
    });
    return { version, sizeBytes: record.sizeBytes, url };
  }

  /** The site offers no test version any more; the file stays stored. */
  async withdraw(actorUserId: string | null): Promise<void> {
    if (!(await this.current())) {
      return;
    }
    await this.settings.change(androidTestAppSettingKey, (before) => ({
      value: { ...androidAppRecord(before.value), withdrawn: true },
      audit: (change) => settingUpdateAudit(actorUserId, change)
    }));
  }

  private async stored(): Promise<unknown> {
    return (await this.settings.getByKey(androidTestAppSettingKey))?.value;
  }

  private async store(key: string, content: Buffer): Promise<string> {
    const put = this.fileStore();
    let url: string;
    let answer: Response;
    try {
      url = await put(key, content);
      answer = await this.open(url, {
        method: "HEAD",
        signal: AbortSignal.timeout(publicAddressTimeoutMs)
      });
    } catch (error) {
      throw androidAppNotStored("the storage did not answer.", error);
    }
    const size = Number(answer.headers.get("content-length") ?? content.length);
    if (!answer.ok || size !== content.length) {
      throw androidAppNotStored(
        `${url} does not give the file (HTTP ${answer.status}).`
      );
    }
    return url;
  }
}

function assertMayFollow(build: number, before: AndroidAppRecord | null) {
  if (!mayFollow(build, before)) {
    throw androidAppNotNewer(build, before!.build);
  }
}
