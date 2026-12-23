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
  ltr,
  rtl;

  static ContentTextDirection fromStorage(String? value) {
    return value == 'rtl'
        ? ContentTextDirection.rtl
        : ContentTextDirection.ltr;
  }
}

class ContentPackCapabilities {
  const ContentPackCapabilities({this.referenceOnly = false});

  /// Read-only reference text, such as the Hebrew Old Testament: the reader
  /// offers no verse tools or annotations for it.
  const ContentPackCapabilities.referenceOnly() : referenceOnly = true;

  final bool referenceOnly;

  factory ContentPackCapabilities.fromJson(Map<String, Object?> json) {
    return ContentPackCapabilities(
      referenceOnly: json['reference_only'] as bool? ?? false,
    );
  }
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
    this.capabilities = const ContentPackCapabilities(),
    this.bundledAssetPath,
    this.downloadUrls = const [],
  });

  final String packId;
  final ContentPackKind kind;
  final String version;
  final String locale;
  final String name;
  final String abbreviation;
  final ContentTextDirection textDirection;
  final ContentPackScope scope;
  final ContentPackCapabilities capabilities;
  final String? bundledAssetPath;
  final List<String> downloadUrls;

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
      capabilities: capabilities,
      bundledAssetPath: json['bundled_asset'] as String?,
      downloadUrls: urls,
    );
  }
}

class ContentPackManifest {
  const ContentPackManifest({required this.packs});

  final List<ContentPackDescriptor> packs;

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
    return ContentPackManifest(packs: packs);
  }
}
