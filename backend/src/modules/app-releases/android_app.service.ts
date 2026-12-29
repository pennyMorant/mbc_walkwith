import {
  publicAndroidTestAppSchema,
  type PublicAndroidTestApp
} from "@mbc/api-contracts";

import { androidTestAppSettingKey } from "../settings/internal_settings.js";
import type { SettingsRepository } from "../settings/settings.repository.js";
import { settingUpdateAudit } from "../settings/settings_audit.js";
import {
  androidAppFileInvalid,
  androidAppNameInvalid,
  androidAppNotNewer,
  androidAppNotStored
} from "./android_app_errors.js";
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
    private readonly settings: Pick<SettingsRepository, "getByKey" | "update">,
    /** Made when it is needed: a backend without the storage still starts. */
    private readonly fileStore: () => PublicFileStore,
    private readonly open: typeof fetch = fetch
  ) {}

  async current(): Promise<PublicAndroidTestApp | null> {
    const setting = await this.settings.getByKey(androidTestAppSettingKey);
    return publicAndroidTestAppSchema.safeParse(setting?.value).data ?? null;
  }

  /**
   * Stores the file in the public bucket, opens it as a visitor does, and only
   * then names it in the setting the site reads. Each build has an address of
   * its own, because the network in front of the bucket keeps copies of these
   * files.
   */
  async publish(
    file: { name: string; content: Buffer },
    actorUserId: string | null
  ): Promise<PublicAndroidTestApp> {
    const [, version, buildText] = fileNamePattern.exec(file.name) ?? [];
    if (!version || !buildText) {
      throw androidAppNameInvalid(file.name);
    }
    const build = Number(buildText);
    const present = await this.current();
    const presentBuild = Number(
      /-(\d+)\.apk$/.exec(present?.url ?? "")?.[1] ?? 0
    );
    if (build <= presentBuild) {
      throw androidAppNotNewer(build, presentBuild);
    }
    const { content } = file;
    if (!content.subarray(0, zipSignature.length).equals(zipSignature)) {
      throw androidAppFileInvalid(file.name);
    }

    const release = {
      version,
      sizeBytes: content.length,
      url: await this.stored(`app/${file.name}`, content)
    };
    await this.offer(release, actorUserId);
    return release;
  }

  /** The site offers no test version any more; the file stays stored. */
  async withdraw(actorUserId: string | null): Promise<void> {
    if (await this.current()) {
      await this.offer(null, actorUserId);
    }
  }

  private async offer(
    release: PublicAndroidTestApp | null,
    actorUserId: string | null
  ) {
    await this.settings.update(
      androidTestAppSettingKey,
      { value: release },
      (change) => settingUpdateAudit(actorUserId, change)
    );
  }

  private async stored(key: string, content: Buffer): Promise<string> {
    const store = this.fileStore();
    let url: string;
    let answer: Response;
    try {
      url = await store(key, content);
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
