import 'dart:ui' as ui;

import 'package:flutter/widgets.dart';

import '../../l10n/app_localizations.dart';

/// The language the App shows: the device's languages resolved against the
/// App's translations the way `MaterialApp` resolves them, since the App has
/// no language setting of its own.
///
/// It is not the device's first language: a device listing Japanese, then
/// Spanish shows the App in Spanish.
Locale appLocaleFor(List<Locale> deviceLocales) {
  return basicLocaleListResolution(
    deviceLocales,
    AppLocalizations.supportedLocales,
  );
}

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
  final countryCode = locale.countryCode;
  if (countryCode == 'TW' || countryCode == 'HK' || countryCode == 'MO') {
    return 'zh-Hant';
  }
  return 'zh-Hans';
}

/// The content locale of the language the App shows now. Requests, push
/// registration and the member's saved language all use it, so content
/// arrives in the language of the screens around it.
String currentAppContentLocale() {
  return contentLocaleFor(appLocaleFor(ui.PlatformDispatcher.instance.locales));
}
