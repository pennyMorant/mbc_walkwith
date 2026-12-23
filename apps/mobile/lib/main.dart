import 'package:audio_service/audio_service.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:path_provider/path_provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'app/walk_with_app.dart';
import 'core/config/app_config.dart';
import 'core/diagnostics/app_error_handlers.dart';
import 'core/diagnostics/app_error_reporter.dart';
import 'core/diagnostics/provider_failure_reporting.dart';
import 'core/media/app_media_session.dart';
import 'core/media/app_media_session_provider.dart';
import 'core/providers/provider_retry.dart';
import 'core/storage/application_directories.dart';
import 'core/storage/shared_preferences_provider.dart';
import 'features/sermons/data/local/sermon_audio_cache_manager.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  // Resolve configuration before anything else: a release or profile build
  // without an https API_BASE_URL stops here with an AppConfigException,
  // before the error handlers below exist to absorb it.
  final appConfig = AppConfig.fromEnvironment();
  final errorReporter = LocalAppErrorReporter();
  installAppErrorHandlers(errorReporter);

  final mediaSession = await AudioService.init<AppMediaSession>(
    builder: AppMediaSession.new,
    config: const AudioServiceConfig(
      androidNotificationChannelId: 'org.mbc.walkwith.playback',
      androidNotificationChannelName: 'MBCG Playback',
      androidNotificationIcon: 'drawable/ic_launcher_monochrome',
      androidStopForegroundOnPause: false,
      fastForwardInterval: Duration(seconds: 15),
      rewindInterval: Duration(seconds: 15),
    ),
  );

  final sharedPreferences = await SharedPreferences.getInstance();
  final supportDirectory = await getApplicationSupportDirectory();
  final sermonAudioCache = SermonAudioCacheManager(
    rootDirectory: supportDirectory,
    errorReporter: errorReporter,
  );
  // Load the offline index in the background; screens that ask before it
  // finishes wait for it. The cache reports a failure itself and retries it
  // on first use, so nothing is left to handle here.
  sermonAudioCache.ensureInitialized().ignore();

  runApp(
    ProviderScope(
      retry: appProviderRetry,
      observers: [ProviderFailureReporter(errorReporter)],
      overrides: [
        appConfigProvider.overrideWithValue(appConfig),
        appErrorReporterProvider.overrideWithValue(errorReporter),
        sharedPreferencesProvider.overrideWithValue(sharedPreferences),
        applicationSupportDirectoryProvider.overrideWithValue(supportDirectory),
        appMediaSessionProvider.overrideWithValue(mediaSession),
        sermonAudioCacheManagerProvider.overrideWithValue(sermonAudioCache),
      ],
      child: WalkWithApp(),
    ),
  );
}
