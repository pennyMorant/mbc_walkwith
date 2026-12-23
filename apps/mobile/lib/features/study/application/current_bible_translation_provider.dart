import 'dart:ui';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/localization/app_content_locale.dart';
import '../data/study_repository.dart';
import '../domain/bible_translation.dart';

/// No bundled pack can be read in the App's language or in English. The
/// manifest ships with the App, so this is a build defect.
class BibleTranslationUnavailable implements Exception {
  const BibleTranslationUnavailable(this.appLocale);

  final Locale appLocale;

  @override
  String toString() =>
      'BibleTranslationUnavailable: no Bible pack for ${appLocale.toLanguageTag()}';
}

/// The one translation the Study tab, the reader, Bible search and the
/// settings page use for the App's language: the installed pack
/// [BibleTranslation.forContentLocale] picks for the App's content locale
/// ([contentLocaleFor], the rule requests and AI answers use too). Callers
/// pass the App's resolved locale (`Localizations.localeOf(context)`).
///
/// Kept alive per locale: the manifest cannot change while the App runs, and
/// the App has a handful of languages.
final currentBibleTranslationProvider =
    FutureProvider.family<BibleTranslation, Locale>((ref, appLocale) async {
      final installed = await ref.watch(bibleTranslationsProvider.future);
      final translation = BibleTranslation.forContentLocale(
        contentLocaleFor(appLocale),
        installed,
      );
      if (translation == null) {
        throw BibleTranslationUnavailable(appLocale);
      }
      return translation;
    });
