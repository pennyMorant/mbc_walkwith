import 'dart:ui' as ui;

import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../l10n/app_localizations.dart';

/// The language the App shows: the device's languages resolved against the
/// App's translations. `MaterialApp` resolves its locale with it too, since
/// the App has no language setting of its own.
///
/// It is not the device's first language: a device listing Japanese, then
/// Spanish shows the App in Spanish. A Chinese device language without a
/// script, as some devices report Taiwan's (`zh_TW`), takes the script of its
/// region first: plain resolution would match it to `zh`, Simplified.
Locale appLocaleFor(List<Locale> deviceLocales) {
  return basicLocaleListResolution([
    for (final locale in deviceLocales) _withChineseScript(locale),
  ], AppLocalizations.supportedLocales);
}

Locale _withChineseScript(Locale locale) {
  if (locale.languageCode != 'zh' || locale.scriptCode != null) {
    return locale;
  }
  return Locale.fromSubtags(
    languageCode: 'zh',
    scriptCode: _traditionalChineseRegions.contains(locale.countryCode)
        ? 'Hant'
        : 'Hans',
    countryCode: locale.countryCode,
  );
}

const _traditionalChineseRegions = {'TW', 'HK', 'MO'};

/// The content locale (`en`, `es`, `zh-Hans`, `zh-Hant`: the contract's
/// `supportedLocales`) the backend localizes content, pushes and AI answers
/// in, for a locale the App shows.
String contentLocaleFor(Locale locale) {
  if (locale.languageCode == 'es') {
    return 'es';
  }
  if (locale.languageCode != 'zh') {
    return 'en';
  }
  // A script decides (zh-Hans-HK is Simplified); only a locale without one
  // is read by its region, as the backend reads tags.
  final script = locale.scriptCode;
  if (script != null) {
    return script == 'Hant' ? 'zh-Hant' : 'zh-Hans';
  }
  return _traditionalChineseRegions.contains(locale.countryCode)
      ? 'zh-Hant'
      : 'zh-Hans';
}

/// The content locale of the language the device asks for now: where
/// [appContentLocaleProvider] starts. Everything the App sends in a language
/// (requests, push registration, the member's saved `appLocale`) reads the
/// provider, so an override or a language change reaches all of them. The
/// defaults built from it (`ApiClient`, `CachedSermonsRepository`,
/// `CachedLifeRepository`) serve tests that build those directly; the App's
/// providers always pass `contentLocaleReader()`.
String currentAppContentLocale() {
  return contentLocaleFor(appLocaleFor(ui.PlatformDispatcher.instance.locales));
}

/// The content locale requests are sent in: the language the App shows,
/// followed while the App runs (Android keeps it running when the device
/// language changes; `WalkWithApp.didChangeLocales` updates it).
///
/// Code that sends requests or caches their answers reads it when it sends
/// ([AppContentLocaleRef.contentLocaleReader]); providers of content the
/// backend localizes refresh on a change
/// ([AppContentLocaleRef.refreshOnContentLocaleChange]). Neither watches it:
/// a watch makes every dependent provider *reload*, which drops the screens
/// showing that content to their loading view.
final appContentLocaleProvider = NotifierProvider<AppContentLocale, String>(
  AppContentLocale.new,
);

class AppContentLocale extends Notifier<String> {
  @override
  String build() => currentAppContentLocale();

  /// Follows the device's new [deviceLocales]; content refreshes only when
  /// the content locale they resolve to changed.
  void followDeviceLocales(List<Locale> deviceLocales) {
    final next = contentLocaleFor(appLocaleFor(deviceLocales));
    if (next != state) {
      state = next;
    }
  }
}

extension AppContentLocaleRef on Ref {
  /// Reads [appContentLocaleProvider] at the moment it is called, without
  /// rebuilding this provider when it changes. It keeps answering after this
  /// provider is disposed (a request still in flight), with the last locale
  /// it saw.
  String Function() contentLocaleReader() {
    var locale = read(appContentLocaleProvider);
    listen<String>(appContentLocaleProvider, (_, next) => locale = next);
    return () => locale;
  }

  /// For a provider of content the backend localizes (sermons, Life posts,
  /// discussion guides): loads it again in the new content locale as a
  /// refresh. Screens keep showing the current content, and their own state
  /// (a typed note, an action under way), until the new language arrives,
  /// and keep it when that fails (`shown`, and `memberStateFor` for the
  /// member's own posts).
  void refreshOnContentLocaleChange() {
    listen<String>(appContentLocaleProvider, (_, _) => invalidateSelf());
  }
}
