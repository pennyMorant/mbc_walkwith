import { describe, expect, test } from "bun:test";

import "./support/render_vue";

const { useI18n } = await import("../src/core/i18n/i18n");

// Words a language writes as English does.
const sameAsEnglish: Record<string, ReadonlySet<string>> = {
  es: new Set(["Audio", "ID", "Material", "Roles"]),
  "zh-Hans": new Set(["ID"]),
  "zh-Hant": new Set(["ID"])
};

async function literalKeys() {
  const root = new URL("../src/", import.meta.url).pathname;
  const keys = new Map<string, string>();
  for await (const file of new Bun.Glob("**/*.{vue,ts}").scan(root)) {
    const source = await Bun.file(root + file).text();
    for (const match of source.matchAll(/\bt\(\s*(?:"([^"]+)"|'([^']+)')\s*\)/g)) {
      keys.set(match[1] ?? match[2] ?? "", file);
    }
    // The two words of `t(open ? "a" : "b")`.
    for (const choice of source.matchAll(/\bt\(([^()]*\?[^()]*)\)/g)) {
      for (const match of (choice[1] ?? "").matchAll(/[?:]\s*(?:"([^"]+)"|'([^']+)')/g)) {
        keys.set(match[1] ?? match[2] ?? "", file);
      }
    }
  }
  return keys;
}

// Characters only Simplified Chinese uses: Traditional Chinese starts from the
// Simplified words, so a word without its own shows them.
const simplified = new Set(
  "无连务请检网络后试录过执权于频该写联统员记时间类账号称创删发归档隐复审处导载传图讲递确认签进会报扫码现资败尝暂测换随经关标为运译证还献数据额计笔个输较启来续费净对争议错误税则筛选总当别状态读条结预胜诉语紧凑开见组择题显闭编辑键设览优级简体圣识仪盘课怀诊断营祷访问块两继欢应构项须户链册邮验规区绝响说仅队备岗围历产补么纲弃约点动头责划属给养众储东财跃长许团单带领书几维护论门训节学习骤阶径锁变场轮调库坏况销这张实业将墙与础钥浏辅绪盖吗绍职从钮种电话页办观浅侧边栏适贴离决参击装听爱乐亲义师华岁园难为车飞"
);

describe("admin copy coverage", () => {
  test("every word the admin looks up reads in all four languages", async () => {
    const { setLocale, t } = useI18n();
    const missing: string[] = [];
    for (const [key, file] of await literalKeys()) {
      const named = /^[a-zA-Z]+(\.[a-zA-Z0-9_]+)+$/.test(key);
      for (const locale of ["en", "es", "zh-Hans", "zh-Hant"] as const) {
        setLocale(locale);
        // An English sentence used as its own key reads in English as written.
        const same = sameAsEnglish[locale]?.has(key) ?? false;
        const wrongScript =
          locale === "zh-Hant" && [...t(key)].some((letter) => simplified.has(letter));
        if (wrongScript || (t(key) === key && !same && (named || locale !== "en"))) {
          missing.push(`${locale}: ${key} (${file})`);
        }
      }
    }
    setLocale("en");
    expect(missing).toEqual([]);
  });
});
