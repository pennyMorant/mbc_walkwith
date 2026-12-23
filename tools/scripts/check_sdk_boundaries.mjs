import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "../..");
const errors = [];

function walk(dir, predicate) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      return walk(fullPath, predicate);
    }
    return predicate(fullPath) ? [fullPath] : [];
  });
}

function relative(fullPath) {
  return path.relative(root, fullPath);
}

function read(relativePath) {
  return readFileSync(path.join(root, relativePath), "utf8");
}

function checkFlutterSurfaceBoundaries() {
  const files = walk(path.join(root, "apps/mobile/lib/features"), (file) =>
    file.endsWith(".dart") && file.includes(`${path.sep}presentation${path.sep}`)
  );

  const forbiddenPatterns = [
    {
      pattern: /package:dio\/dio\.dart/,
      reason: "Flutter presentation must not import Dio directly"
    },
    {
      pattern: /package:http\//,
      reason: "Flutter presentation must not import raw HTTP directly"
    },
    {
      pattern: /core\/api\/api_client\.dart/,
      reason: "Flutter presentation must use repositories/providers, not ApiClient"
    },
    {
      pattern: /apiClientProvider/,
      reason: "Flutter presentation must not read apiClientProvider directly"
    },
    {
      pattern: /data\/remote\/mock_|data\/mock_/,
      reason: "Flutter presentation must not import mock data sources directly"
    }
  ];

  for (const file of files.map(relative)) {
    const source = read(file);
    for (const rule of forbiddenPatterns) {
      if (rule.pattern.test(source)) {
        errors.push(`${file}: ${rule.reason}`);
      }
    }
  }
}

const platformPackages = [
  "shared_preferences",
  "flutter_secure_storage",
  "path_provider",
  "drift",
  "sqflite",
  "just_audio",
  "audio_service",
  "audio_session",
  "flutter_tts",
  "firebase_core",
  "firebase_messaging",
  "firebase_auth",
  "google_sign_in",
  "flutter_local_notifications",
  "flutter_timezone",
  "url_launcher",
  "share_plus"
];

const presentationRepositoryReads = [
  {
    file: "features/life/presentation/widgets/newcomer_welcome_sheet.dart",
    provider: "newcomerRepositoryProvider",
    reason: "one-shot newcomer welcome submission"
  },
  {
    file: "features/sermons/presentation/widgets/sermon_ai_question_sheet.dart",
    provider: "sermonAiRepositoryProvider",
    reason: "one-shot AI answer shown in the sheet"
  },
  {
    file: "features/study/presentation/widgets/ai_study_sheet.dart",
    provider: "aiStudyRepositoryProvider",
    reason: "one-shot AI answer shown in the sheet"
  },
  {
    file: "features/study/presentation/bible_reader_page.dart",
    provider: "readerSettingsRepositoryProvider",
    reason: "scroll offsets saved by the page's scroll session after dispose"
  }
];

function mobileFiles(...segments) {
  return walk(path.join(root, "apps/mobile/lib"), (file) => {
    if (!file.endsWith(".dart") || file.endsWith(".g.dart")) {
      return false;
    }
    const rel = path.relative(path.join(root, "apps/mobile/lib"), file).split(path.sep);
    return segments.some((segment) => segment(rel));
  }).map(relative);
}

const isFeatureLayer = (layer) => (rel) => rel[0] === "features" && rel[2] === layer;
const isTopLevel = (dir) => (rel) => rel[0] === dir;

function checkFlutterLayerBoundaries() {
  // UI renders state and forwards intents; storage, audio, TTS, push and
  // sign-in SDKs belong to repositories and platform services.
  for (const file of mobileFiles(isFeatureLayer("presentation"), isTopLevel("shared"))) {
    const source = read(file);
    for (const name of platformPackages) {
      if (source.includes(`package:${name}/`)) {
        errors.push(`${file}: Flutter UI must not import ${name}; use a repository or platform service`);
      }
    }
  }

  // RefreshIndicator drops the future onRefresh returns, so a failed refresh
  // becomes an uncaught error; AppRefreshIndicator settles it.
  for (const file of mobileFiles(isFeatureLayer("presentation"), isTopLevel("shared"))) {
    if (file.endsWith("shared/widgets/app_refresh_indicator.dart")) {
      continue;
    }
    if (/(?<![\w.])RefreshIndicator(?:\.adaptive)?\(/.test(read(file))) {
      errors.push(`${file}: use AppRefreshIndicator instead of RefreshIndicator`);
    }
  }

  // UI reaches repositories through providers and feature actions. The
  // listed reads are one-shot requests whose result only the open sheet or
  // page shows, or device preferences handed to a widget-owned session.
  for (const file of mobileFiles(isFeatureLayer("presentation"), isTopLevel("shared"))) {
    const source = read(file);
    for (const match of source.matchAll(/\.(?:read|watch)\(\s*([A-Za-z0-9_]+RepositoryProvider)\b/g)) {
      const allowed = presentationRepositoryReads.some(
        (entry) => file.endsWith(entry.file) && entry.provider === match[1]
      );
      if (!allowed) {
        errors.push(
          `${file}: Flutter UI must not read ${match[1]} directly; add a feature action or provider`
        );
      }
    }
  }

  // Data, domain, application and core code must not depend on widgets: a
  // WidgetRef dies with its widget, and presentation imports invert layering.
  const nonUiFiles = mobileFiles(
    isFeatureLayer("data"),
    isFeatureLayer("domain"),
    isFeatureLayer("application"),
    isTopLevel("core")
  );
  for (const file of nonUiFiles) {
    const source = read(file);
    if (/\bWidgetRef\b/.test(source)) {
      errors.push(`${file}: non-UI code must not take a WidgetRef; use the provider's own Ref`);
    }
    if (/^(import|export) '[^']*presentation\//m.test(source)) {
      errors.push(`${file}: non-UI code must not import presentation files`);
    }
  }

  // Riverpod state holders live in application/. Data keeps storage, API and
  // platform access only, so a Notifier there mixes state with its source.
  const stateHolderBase =
    /\bclass\s+(\w+)(?:\s*<[^{]*?>)?\s+extends\s+(\$?(?:AutoDispose)?(?:Family)?(?:Async|Stream|State)?Notifier)\b/g;
  for (const file of mobileFiles(isFeatureLayer("data"))) {
    const source = read(file).replace(/\/\/.*$/gm, "");
    for (const match of source.matchAll(stateHolderBase)) {
      const feature = file.split(path.sep)[4];
      errors.push(
        `${file}: ${match[1]} extends ${match[2]}; move Riverpod state holders to features/${feature}/application/ and keep data to storage, API and platform access`
      );
    }
  }

  // Domain models stay plain Dart so every layer can use them.
  for (const file of mobileFiles(isFeatureLayer("domain"))) {
    const source = read(file);
    const forbidden = [
      [/^import '(\.\.\/)+[^']*data\//m, "data-layer files"],
      [/package:(?:flutter_)?riverpod\//, "Riverpod"],
      [/package:dio\/|package:drift\//, "transport or database packages"],
      [/package:flutter\/material\.dart/, "Material widgets"]
    ];
    for (const [pattern, label] of forbidden) {
      if (pattern.test(source)) {
        errors.push(`${file}: domain code must not import ${label}`);
      }
    }
  }
}

function checkAdminWebSurfaceBoundaries() {
  const files = walk(path.join(root, "apps/admin_web/src/features"), (file) =>
    /\.(ts|vue)$/.test(file)
  );

  const forbiddenPatterns = [
    {
      pattern: /\bfetch\s*\(/,
      reason: "Admin Web feature surfaces must use core/api helpers, not fetch"
    },
    {
      pattern: /from\s+["']@\/core\/api\/client["']/,
      reason: "Admin Web feature surfaces must not import the raw ApiClient"
    }
  ];

  for (const file of files.map(relative)) {
    const source = read(file);
    for (const rule of forbiddenPatterns) {
      if (rule.pattern.test(source)) {
        errors.push(`${file}: ${rule.reason}`);
      }
    }
  }
}

checkFlutterSurfaceBoundaries();
checkFlutterLayerBoundaries();
checkAdminWebSurfaceBoundaries();

if (errors.length > 0) {
  console.error(errors.map((error) => `error: ${error}`).join("\n"));
  process.exit(1);
}

console.log("SDK boundaries ok: mobile/admin surfaces use repository or API helper boundaries, and mobile layers stay separated.");
