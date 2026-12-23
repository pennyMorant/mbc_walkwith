import 'dart:convert';
import 'dart:ui';

enum ContentPackKind {
  bibleText('bible_text'),
  knowledge('knowledge'),
  commentary('commentary'),
  lexicon('lexicon'),
  crossRefs('cross_refs'),
  audioTiming('audio_timing');

  const ContentPackKind(this.storageValue);

  final String storageValue;

  static ContentPackKind fromStorage(String? value) {
    return ContentPackKind.values.firstWhere(
      (kind) => kind.storageValue == value,
      orElse: () => ContentPackKind.bibleText,
    );
  }
}

enum ContentPackScope {
  full('full'),
  ot('ot'),
  nt('nt');

  const ContentPackScope(this.storageValue);

  final String storageValue;

  static ContentPackScope fromStorage(String? value) {
    return ContentPackScope.values.firstWhere(
      (scope) => scope.storageValue == value,
      orElse: () => ContentPackScope.full,
    );
  }
}

enum ContentTextDirection {
  ltr('ltr'),
  rtl('rtl');

  const ContentTextDirection(this.storageValue);

  final String storageValue;

  TextDirection get uiDirection =>
      this == ContentTextDirection.rtl ? TextDirection.rtl : TextDirection.ltr;

  static ContentTextDirection fromStorage(String? value) {
    return value == 'rtl'
        ? ContentTextDirection.rtl
        : ContentTextDirection.ltr;
  }
}

class ContentPackCapabilities {
  const ContentPackCapabilities({
    this.read = true,
    this.search = true,
    this.annotate = true,
    this.readingPlan = true,
    this.referenceOnly = false,
  });

  const ContentPackCapabilities.referenceOnly()
    : read = true,
      search = true,
      annotate = false,
      readingPlan = false,
      referenceOnly = true;

  final bool read;
  final bool search;
  final bool annotate;
  final bool readingPlan;
  final bool referenceOnly;

  factory ContentPackCapabilities.fromJson(Map<String, Object?>? json) {
    if (json == null) {
      return const ContentPackCapabilities();
    }
    return ContentPackCapabilities(
      read: json['read'] as bool? ?? true,
      search: json['search'] as bool? ?? true,
      annotate: json['annotate'] as bool? ?? true,
      readingPlan: json['reading_plan'] as bool? ?? true,
      referenceOnly: json['reference_only'] as bool? ?? false,
    );
  }

  factory ContentPackCapabilities.fromJsonString(String? raw) {
    if (raw == null || raw.trim().isEmpty) {
      return const ContentPackCapabilities();
    }
    final decoded = jsonDecode(raw);
    if (decoded is Map<String, Object?>) {
      return ContentPackCapabilities.fromJson(decoded);
    }
    if (decoded is Map) {
      return ContentPackCapabilities.fromJson(
        decoded.map((k, v) => MapEntry(k.toString(), v)),
      );
    }
    return const ContentPackCapabilities();
  }

  Map<String, Object?> toJson() => {
    'read': read,
    'search': search,
    'annotate': annotate,
    'reading_plan': readingPlan,
    'reference_only': referenceOnly,
  };
}

class ContentPackDescriptor {
  const ContentPackDescriptor({
    required this.packId,
    required this.kind,
    required this.version,
    required this.locale,
    required this.name,
    required this.abbreviation,
    this.textDirection = ContentTextDirection.ltr,
    this.scope = ContentPackScope.full,
    this.versification = 'protestant',
    this.capabilities = const ContentPackCapabilities(),
    this.bundledAssetPath,
    this.downloadUrls = const [],
    this.sha256,
    this.compressedBytes = 0,
    this.copyright = 'Public Domain',
    this.sourceUrl = '',
  });

  final String packId;
  final ContentPackKind kind;
  final String version;
  final String locale;
  final String name;
  final String abbreviation;
  final ContentTextDirection textDirection;
  final ContentPackScope scope;
  final String versification;
  final ContentPackCapabilities capabilities;
  final String? bundledAssetPath;
  final List<String> downloadUrls;
  final String? sha256;
  final int compressedBytes;
  final String copyright;
  final String sourceUrl;

  bool get isBundled =>
      bundledAssetPath != null && bundledAssetPath!.trim().isNotEmpty;

  bool get isDownloadable => downloadUrls.isNotEmpty;

  factory ContentPackDescriptor.fromJson(Map<String, Object?> json) {
    final rawUrls = json['download_urls'];
    final urls = rawUrls is List
        ? rawUrls.whereType<String>().where((u) => u.trim().isNotEmpty).toList()
        : const <String>[];
    final rawCaps = json['capabilities'];
    final capabilities = rawCaps is Map
        ? ContentPackCapabilities.fromJson(
            rawCaps.map((k, v) => MapEntry(k.toString(), v)),
          )
        : const ContentPackCapabilities();

    return ContentPackDescriptor(
      packId: json['pack_id'] as String? ?? '',
      kind: ContentPackKind.fromStorage(json['kind'] as String?),
      version: json['version'] as String? ?? '1',
      locale: json['locale'] as String? ?? 'en',
      name: json['name'] as String? ?? '',
      abbreviation: json['abbreviation'] as String? ?? '',
      textDirection: ContentTextDirection.fromStorage(
        json['text_direction'] as String?,
      ),
      scope: ContentPackScope.fromStorage(json['scope'] as String?),
      versification: json['versification'] as String? ?? 'protestant',
      capabilities: capabilities,
      bundledAssetPath: json['bundled_asset'] as String?,
      downloadUrls: urls,
      sha256: json['sha256'] as String?,
      compressedBytes: (json['compressed_bytes'] as num?)?.toInt() ?? 0,
      copyright: json['copyright'] as String? ?? 'Public Domain',
      sourceUrl: json['source_url'] as String? ?? '',
    );
  }
}

class ContentPackManifest {
  const ContentPackManifest({
    required this.schemaVersion,
    required this.generatedAt,
    required this.packs,
  });

  final int schemaVersion;
  final String generatedAt;
  final List<ContentPackDescriptor> packs;

  ContentPackDescriptor? findById(String packId) {
    for (final pack in packs) {
      if (pack.packId == packId) {
        return pack;
      }
    }
    return null;
  }

  List<ContentPackDescriptor> packsByKind(ContentPackKind kind) {
    return packs.where((pack) => pack.kind == kind).toList(growable: false);
  }

  factory ContentPackManifest.fromJson(Map<String, Object?> json) {
    final rawPacks = json['packs'];
    final packs = rawPacks is List
        ? rawPacks
              .whereType<Map>()
              .map(
                (entry) => ContentPackDescriptor.fromJson(
                  entry.map((k, v) => MapEntry(k.toString(), v)),
                ),
              )
              .where((pack) => pack.packId.isNotEmpty)
              .toList(growable: false)
        : const <ContentPackDescriptor>[];
    return ContentPackManifest(
      schemaVersion: (json['schema_version'] as num?)?.toInt() ?? 1,
      generatedAt: json['generated_at'] as String? ?? '',
      packs: packs,
    );
  }
}
