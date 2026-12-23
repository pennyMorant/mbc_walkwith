import 'package:flutter/material.dart';

import '../../../../l10n/app_localizations.dart';
import '../../../notifications/application/push_notifications_controller.dart';
import '../../../notifications/presentation/notification_error_message.dart';
import '../../../study/domain/bible_translation.dart';

class PreferenceLanguageControl extends StatelessWidget {
  const PreferenceLanguageControl({
    super.key,
    required this.locale,
    required this.translation,
    required this.onOpenSettings,
  });

  final Locale locale;

  /// The translation the App reads in [locale], from the bundled pack; null
  /// until it is known.
  final BibleTranslation? translation;
  final VoidCallback onOpenSettings;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final translation = this.translation;
    final subtitle = [
      '${l10n.systemLanguageLabel}: ${_localeLabel(locale)}',
      if (translation != null)
        '${l10n.bibleTranslationLabel}: ${translation.name} '
            '(${translation.abbreviation})',
    ].join('\n');

    return ListTile(
      contentPadding: EdgeInsets.zero,
      leading: const Icon(Icons.language),
      title: Text(l10n.languageTitle),
      subtitle: Text(subtitle),
      trailing: const Icon(Icons.chevron_right),
      onTap: onOpenSettings,
    );
  }
}

class PreferenceNotificationPermissionControl extends StatelessWidget {
  const PreferenceNotificationPermissionControl({
    super.key,
    required this.state,
    required this.onPressed,
  });

  final PushNotificationsState state;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final enabled = state.permissionGranted;
    final subtitle = !state.supported
        ? l10n.notificationDeviceUnavailableBody
        : enabled
        ? l10n.notificationPermissionEnabledBody
        : l10n.notificationPermissionDisabledBody;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        SwitchListTile.adaptive(
          contentPadding: EdgeInsets.zero,
          secondary: const Icon(Icons.notifications_active_outlined),
          title: Text(l10n.notificationPermissionTitle),
          subtitle: Text(subtitle),
          value: enabled,
          onChanged: state.supported && !state.isLoading
              ? (_) => onPressed()
              : null,
        ),
        if (state.lastError case final error?)
          Padding(
            padding: const EdgeInsets.only(left: 56, right: 16, bottom: 8),
            child: Text(
              notificationErrorMessage(
                error,
                fallback: l10n.notificationPermissionActionError,
              ),
              style: Theme.of(context).textTheme.bodySmall?.copyWith(
                color: Theme.of(context).colorScheme.error,
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
      ],
    );
  }
}

String _localeLabel(Locale locale) {
  return switch (locale.languageCode) {
    'en' => 'English',
    'es' => 'Español',
    'zh' when _usesTraditionalChinese(locale) => '繁體中文',
    'zh' => '简体中文',
    _ => locale.toLanguageTag(),
  };
}

bool _usesTraditionalChinese(Locale locale) {
  if (locale.scriptCode == 'Hant') {
    return true;
  }
  return switch (locale.countryCode) {
    'TW' || 'HK' || 'MO' => true,
    _ => false,
  };
}
