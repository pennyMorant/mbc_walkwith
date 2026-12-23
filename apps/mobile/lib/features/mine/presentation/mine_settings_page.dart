import 'dart:async';

import 'package:app_settings/app_settings.dart' as device_settings;
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../app/app_routes.dart';
import '../../../core/settings/app_text_scale_provider.dart';
import '../../../l10n/app_localizations.dart';
import '../../../shared/widgets/md3_expressive.dart';
import '../../../shared/widgets/secondary_app_bar.dart';
import '../../../theme/app_colors.dart';
import '../../../theme/theme_provider.dart';
import '../../notifications/application/push_notifications_controller.dart';
import '../../sermons/application/sermon_offline_audio_actions.dart';
import '../../sermons/data/local/sermon_audio_cache_manager.dart';
import '../../study/application/current_bible_translation_provider.dart';
import '../../study/application/reader_assist_settings_provider.dart';
import 'widgets/preference_settings_card.dart';

class MineSettingsPage extends ConsumerWidget {
  const MineSettingsPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context)!;
    final locale = Localizations.localeOf(context);
    final translation = ref
        .watch(currentBibleTranslationProvider(locale))
        .value;
    final themeMode = ref.watch(themeModeProvider);
    final textScale = ref.watch(appTextScaleProvider);
    final readerAssistSettings = ref.watch(readerAssistSettingsProvider);
    final pushState = ref.watch(pushNotificationsControllerProvider);
    final cacheStats =
        ref.watch(sermonAudioCacheStatsProvider).value ??
        SermonAudioCacheStats.empty;

    return Scaffold(
      appBar: SecondaryAppBar(
        title: l10n.preferencesTitle,
        onBack: () => _goBack(context),
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 4, 20, 28),
        children: [
          PreferenceSettingsCard(
            themeMode: themeMode,
            onThemeModeChanged: (mode) {
              ref.read(themeModeProvider.notifier).updateThemeMode(mode);
            },
            textScale: textScale,
            onTextScaleChanged: (scale) {
              ref.read(appTextScaleProvider.notifier).update(scale);
            },
            locale: locale,
            translation: translation,
            onOpenLanguageSettings: _openLanguageSettings,
            pushState: pushState,
            onNotificationPermissionPressed: () {
              final controller = ref.read(
                pushNotificationsControllerProvider.notifier,
              );
              if (pushState.permissionGranted) {
                unawaited(
                  controller.openSystemNotificationSettingsAndRefresh(),
                );
              } else {
                unawaited(controller.requestPermissionAndSync());
              }
            },
            readerAssistSettings: readerAssistSettings,
            onChapterPeopleChanged: ref
                .read(readerAssistSettingsProvider.notifier)
                .updateChapterPeople,
            onChapterPlacesChanged: ref
                .read(readerAssistSettingsProvider.notifier)
                .updateChapterPlaces,
            onLexiconChanged: ref
                .read(readerAssistSettingsProvider.notifier)
                .updateLexicon,
          ),
          const SizedBox(height: 14),
          _OfflineSermonCacheCard(
            stats: cacheStats,
            onClear: cacheStats.count > 0
                ? () => _confirmClearAudioCache(context, ref)
                : null,
          ),
        ],
      ),
    );
  }

  Future<void> _confirmClearAudioCache(
    BuildContext context,
    WidgetRef ref,
  ) async {
    final l10n = AppLocalizations.of(context)!;
    // Read before the dialog: the page can close while it is open, and its
    // ref is unusable after that.
    final actions = ref.read(sermonOfflineAudioActionsProvider);
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: Text(l10n.sermonOfflineCacheClearTitle),
        content: Text(l10n.sermonOfflineCacheClearConfirm),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(false),
            child: Text(l10n.cancelAction),
          ),
          FilledButton(
            onPressed: () => Navigator.of(dialogContext).pop(true),
            child: Text(l10n.clearAction),
          ),
        ],
      ),
    );
    if (confirmed == true) {
      final cleared = await actions.clearAll();
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              cleared
                  ? l10n.sermonOfflineCacheClearedMessage
                  : l10n.sermonOfflineCacheClearFailed,
            ),
          ),
        );
      }
    }
  }

  Future<void> _openLanguageSettings() async {
    await device_settings.AppSettings.openAppSettings(
      type: defaultTargetPlatform == TargetPlatform.android
          ? device_settings.AppSettingsType.appLocale
          : device_settings.AppSettingsType.settings,
    );
  }

  void _goBack(BuildContext context) {
    if (context.canPop()) {
      context.pop();
      return;
    }
    context.goNamed(AppRouteNames.mine);
  }
}

class _OfflineSermonCacheCard extends StatelessWidget {
  const _OfflineSermonCacheCard({required this.stats, required this.onClear});

  final SermonAudioCacheStats stats;
  final VoidCallback? onClear;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final theme = Theme.of(context);
    final colorScheme = theme.colorScheme;
    final subtitle = stats.count == 0
        ? l10n.sermonOfflineCacheEmpty
        : l10n.sermonOfflineCacheSummary(
            stats.count,
            _formatBytes(stats.totalBytes),
          );

    return Material(
      color: colorScheme.tintedCardColor,
      borderRadius: BorderRadius.circular(Md3ExpressiveTokens.outerRadius),
      clipBehavior: Clip.antiAlias,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 14, 14, 14),
        child: Row(
          children: [
            Md3ExpressiveIconBadge(
              icon: Icons.offline_pin_outlined,
              backgroundColor: colorScheme.secondaryContainer,
              foregroundColor: colorScheme.onSecondaryContainer,
              shape: Md3ExpressiveBadgeShape.squircle,
              size: 38,
              iconSize: 20,
            ),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    l10n.sermonOfflineCacheTitle,
                    style: theme.textTheme.titleSmall?.copyWith(
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    subtitle,
                    style: theme.textTheme.bodySmall?.copyWith(
                      color: colorScheme.onSurfaceVariant,
                    ),
                  ),
                ],
              ),
            ),
            if (onClear != null)
              TextButton(onPressed: onClear, child: Text(l10n.clearAction)),
          ],
        ),
      ),
    );
  }

  static String _formatBytes(int bytes) {
    if (bytes < 1024) {
      return '$bytes B';
    }
    final kb = bytes / 1024;
    if (kb < 1024) {
      return '${kb.toStringAsFixed(1)} KB';
    }
    final mb = kb / 1024;
    if (mb < 1024) {
      return '${mb.toStringAsFixed(1)} MB';
    }
    return '${(mb / 1024).toStringAsFixed(2)} GB';
  }
}
