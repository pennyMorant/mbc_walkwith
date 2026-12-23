import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../l10n/app_localizations.dart';

/// The App's strings in the language it shows, for work that runs without a
/// BuildContext, such as rescheduling the reading plan reminder at App start.
///
/// Each call reads the device languages again. `WalkWithApp` sets no
/// `locale`, so `MaterialApp` picks one of the supported languages from the
/// device's preferred languages with [basicLocaleListResolution]; this
/// picks the same one.
final appLocalizationsResolverProvider = Provider<AppLocalizations Function()>(
  (ref) =>
      () => appLocalizationsFor(
        WidgetsBinding.instance.platformDispatcher.locales,
      ),
);

AppLocalizations appLocalizationsFor(List<Locale> preferredLocales) {
  return lookupAppLocalizations(
    basicLocaleListResolution(
      preferredLocales,
      AppLocalizations.supportedLocales,
    ),
  );
}
