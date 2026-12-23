import 'dart:ui';

import '../../../core/content_packs/content_pack_models.dart';

/// A Bible translation the App ships as a content pack. Its id, names,
/// language and abilities come from the pack manifest
/// (`assets/bible_packs/manifest.json`); the App keeps no second list.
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

  /// The pack of the Westminster Leningrad Codex the reader shows beside the
  /// Old Testament when the Hebrew parallel is on.
  static const hebrewParallelId = 'hebwlc';

  /// The language a member reads when the App's language has no pack.
  static const _fallbackLanguage = 'en';

  final String id;

  /// The pack's BCP 47 language tag, such as `en`, `zh-Hans` or `hbo`.
  final String localeCode;
  final String name;
  final String abbreviation;
  final ContentTextDirection textDirection;
  final ContentPackScope scope;
  final ContentPackCapabilities capabilities;

  /// The primary language subtag of [localeCode], lower case.
  String get languageCode => _languageOf(localeCode);

  bool get usesEnglishNames => languageCode == 'en';
  bool get isReferenceOnly => capabilities.referenceOnly;
  bool get isRtl => textDirection == ContentTextDirection.rtl;
  bool get isOldTestamentOnly => scope == ContentPackScope.ot;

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

  /// The translation a member using the App in [appLocale] reads, chosen
  /// from the [installed] packs: one in the App's language (for Chinese, the
  /// matching script), otherwise English. Reference-only and partial packs,
  /// such as the Hebrew Old Testament, are never chosen. Null when no pack
  /// fits.
  ///
  /// A language with no pack of its own (Spanish until a Spanish pack ships)
  /// reads the English pack under that pack's own name.
  static BibleTranslation? forAppLocale(
    Locale appLocale,
    List<BibleTranslation> installed,
  ) {
    final readable = installed
        .where(
          (translation) =>
              !translation.isReferenceOnly &&
              translation.scope == ContentPackScope.full,
        )
        .toList(growable: false);
    final language = appLocale.languageCode.toLowerCase();
    if (language == 'zh') {
      final script = _chineseScript(appLocale);
      final sameScript = _firstWhereOrNull(
        readable,
        (translation) =>
            translation.localeCode.toLowerCase() ==
            'zh-${script.toLowerCase()}',
      );
      if (sameScript != null) {
        return sameScript;
      }
    }
    return _firstWhereOrNull(
          readable,
          (translation) => translation.languageCode == language,
        ) ??
        _firstWhereOrNull(
          readable,
          (translation) => translation.languageCode == _fallbackLanguage,
        );
  }
}

/// `Hant` for Traditional Chinese (named, or implied by Taiwan, Hong Kong
/// or Macao), otherwise `Hans`.
String _chineseScript(Locale locale) {
  final scriptCode = locale.scriptCode;
  if (scriptCode == 'Hant' || scriptCode == 'Hans') {
    return scriptCode!;
  }
  return switch (locale.countryCode) {
    'TW' || 'HK' || 'MO' => 'Hant',
    _ => 'Hans',
  };
}

String _languageOf(String localeCode) {
  return localeCode.split(RegExp('[-_]')).first.toLowerCase();
}

BibleTranslation? _firstWhereOrNull(
  List<BibleTranslation> translations,
  bool Function(BibleTranslation translation) test,
) {
  for (final translation in translations) {
    if (test(translation)) {
      return translation;
    }
  }
  return null;
}
