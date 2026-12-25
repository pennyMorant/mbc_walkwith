import '../core/localization/app_content_locale.dart';

import 'dart:async';

import 'package:dynamic_color/dynamic_color.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../shared/utils/session_retry.dart';
import '../core/identity/member_app_locale.dart';
import '../core/settings/app_text_scale_provider.dart';
import '../features/giving/application/giving_statement_cleanup.dart';
import '../features/notifications/application/notification_opener.dart';
import '../features/notifications/application/notification_permission_controller.dart';
import '../features/notifications/application/push_notifications_controller.dart';
import '../features/reading_plans/application/reading_plan_checkin_sync.dart';
import '../features/reading_plans/application/reading_plan_reminder_controller.dart';
import '../l10n/app_localizations.dart';
import '../theme/app_theme.dart';
import '../theme/theme_provider.dart';
import 'app_location_opening.dart';
import 'app_router.dart';

class WalkWithApp extends ConsumerStatefulWidget {
  const WalkWithApp({super.key});

  @override
  ConsumerState<WalkWithApp> createState() => _WalkWithAppState();
}

class _WalkWithAppState extends ConsumerState<WalkWithApp>
    with WidgetsBindingObserver {
  final _router = createAppRouter();

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      // Local notifications start without Firebase, so the reading plan
      // reminder opens its screen, also when its tap launched the App.
      _startNotificationOpener();
      // Push registration and the reminder below wait for its answer.
      unawaited(
        ref.read(notificationPermissionProvider.notifier).askOnFirstStart(),
      );
      unawaited(ref.read(pushNotificationsControllerProvider.notifier).start());
      // Listened, not read: a provider nobody listens to is inactive, and
      // its listener misses the sign-ins and sign-outs it sends for.
      ref.listenManual(readingPlanCheckinSyncProvider, (_, _) {});
      ref.listenManual(memberAppLocaleSyncProvider, (_, _) {});
      ref.listenManual(givingStatementCleanupProvider, (_, _) {});
      _rescheduleReminder();
    });
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      // A launch in the background, for example for a push while the device
      // was locked, can fail to read the stored session.
      restoreSessionAgainIfFailed(ref);
      // Starts local notifications again if their start failed.
      _startNotificationOpener();
      unawaited(_syncNotificationsOnResume());
      unawaited(ref.read(readingPlanCheckinSyncProvider).sendQueued());
    }
  }

  /// The notification permission changes only outside the App, so it is read
  /// once here; push registration and the reminder use that reading.
  Future<void> _syncNotificationsOnResume() async {
    await ref.read(notificationPermissionProvider.notifier).refresh();
    if (!mounted) {
      return;
    }
    unawaited(
      ref.read(pushNotificationsControllerProvider.notifier).syncOnResume(),
    );
    // The member may be back in another time zone without a cold start.
    _rescheduleReminder();
  }

  @override
  void didChangeLocales(List<Locale>? locales) {
    super.didChangeLocales(locales);
    if (locales != null) {
      ref.read(appContentLocaleProvider.notifier).followDeviceLocales(locales);
    }
    unawaited(
      ref
          .read(pushNotificationsControllerProvider.notifier)
          .syncCurrentSession(),
    );
    // The reminder text is in the App's language, which follows the device.
    _rescheduleReminder();
    unawaited(ref.read(memberAppLocaleSyncProvider).save());
  }

  void _startNotificationOpener() {
    unawaited(
      ref
          .read(notificationOpenerProvider)
          .start((route) => openAppLocation(_router, route)),
    );
  }

  void _rescheduleReminder() {
    unawaited(
      ref.read(readingPlanReminderProvider.notifier).rescheduleIfEnabled(),
    );
  }

  @override
  Widget build(BuildContext context) {
    final themeMode = ref.watch(themeModeProvider);
    final textScale = ref.watch(appTextScaleProvider);

    return DynamicColorBuilder(
      builder: (lightDynamic, darkDynamic) {
        return MaterialApp.router(
          title: 'MBCG',
          debugShowCheckedModeBanner: false,
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          // The same language content is requested in.
          localeListResolutionCallback: (deviceLocales, _) =>
              appLocaleFor(deviceLocales ?? const []),
          theme: AppTheme.build(lightDynamic, Brightness.light),
          darkTheme: AppTheme.build(darkDynamic, Brightness.dark),
          themeMode: themeMode,
          routerConfig: _router,
          builder: (context, child) {
            final mediaQuery = MediaQuery.of(context);
            return MediaQuery(
              data: mediaQuery.copyWith(
                textScaler: textScalerForPreference(
                  textScale,
                  mediaQuery.textScaler,
                ),
              ),
              child: child ?? const SizedBox.shrink(),
            );
          },
        );
      },
    );
  }
}
