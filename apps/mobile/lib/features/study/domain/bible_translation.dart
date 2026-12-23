import 'dart:ui';

import '../../../core/content_packs/content_pack_models.dart';

class BibleTranslation {
  const BibleTranslation({
    required this.id,
    required this.localeCode,
    required this.name,
    required this.abbreviation,
    this.textDirection = ContentTextDirection.ltr,
    this.scope = ContentPackScope.full,
    this.capabilities = const ContentPackCapabilities(),
  });

  final String id;
  final String localeCode;
  final String name;
  final String abbreviation;
  final ContentTextDirection textDirection;
  final ContentPackScope scope;
  final ContentPackCapabilities capabilities;

  bool get usesEnglishNames => id == web.id;
  bool get usesTraditionalChineseNames => id == cuvt.id;
  bool get isReferenceOnly => capabilities.referenceOnly;
  bool get isRtl => textDirection == ContentTextDirection.rtl;
  bool get isOldTestamentOnly => scope == ContentPackScope.ot;

  static const web = BibleTranslation(
    id: 'web',
    localeCode: 'en',
    name: 'World English Bible',
    abbreviation: 'WEB',
  );

  static const cuvs = BibleTranslation(
    id: 'cuvs',
    localeCode: 'zh-Hans',
    name: '新标点和合本',
    abbreviation: '和合本',
  );

  static const cuvt = BibleTranslation(
    id: 'cuvt',
    localeCode: 'zh-Hant',
    name: '新標點和合本',
    abbreviation: '和合本',
  );

  static const rvr1909 = BibleTranslation(
    id: 'rvr1909',
    localeCode: 'es',
    name: 'Reina-Valera 1909',
    abbreviation: 'RVR1909',
  );

  static const hebwlc = BibleTranslation(
    id: 'hebwlc',
    localeCode: 'hbo',
    name: 'עברית (WLC)',
    abbreviation: 'WLC',
    textDirection: ContentTextDirection.rtl,
    scope: ContentPackScope.ot,
    capabilities: ContentPackCapabilities.referenceOnly(),
  );

  static const values = [cuvs, cuvt, web, rvr1909, hebwlc];

  static BibleTranslation fromDescriptor(ContentPackDescriptor descriptor) {
    return BibleTranslation(
      id: descriptor.packId,
      localeCode: descriptor.locale,
      name: descriptor.name,
      abbreviation: descriptor.abbreviation,
      textDirection: descriptor.textDirection,
      scope: descriptor.scope,
      capabilities: descriptor.capabilities,
    );
  }

  static BibleTranslation fromLocale(Locale locale) {
    if (locale.languageCode == 'es') {
      return rvr1909;
    }
    if (locale.languageCode != 'zh') {
      return web;
    }

    final scriptCode = locale.scriptCode;
    if (scriptCode == 'Hant') {
      return cuvt;
    }
    if (scriptCode == 'Hans') {
      return cuvs;
    }

    return switch (locale.countryCode) {
      'TW' || 'HK' || 'MO' => cuvt,
      _ => cuvs,
    };
  }

  static BibleTranslation fromId(String id) {
    return values.firstWhere(
      (translation) => translation.id == id,
      orElse: () => cuvs,
    );
  }
}
