import 'dart:async';

import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../../core/diagnostics/app_error_reporter.dart';
import '../../../core/diagnostics/unexpected_error_reporting.dart';
import '../../../core/firebase/firebase_app_initializer.dart';
import '../../../core/storage/shared_preferences_provider.dart';
import '../domain/push_device.dart';
import 'firebase_push_device_registration.dart';
import 'push_backend_inbox_item.dart';
import 'push_local_notification_presenter.dart';
import 'push_notification_inbox_repository.dart';
import 'push_notification_platform_types.dart';
import 'push_notification_route.dart';

final pushNotificationPlatformServiceProvider =
    Provider<PushNotificationPlatformService>(
      (ref) => FirebasePushNotificationPlatformService(
        preferences: ref.watch(sharedPreferencesProvider),
        firebaseInitializer: ref.watch(firebaseAppInitializerProvider),
        inboxRepository: ref.watch(pushNotificationInboxRepositoryProvider),
        errorReporter: ref.watch(appErrorReporterProvider),
      ),
    );

abstract class PushNotificationPlatformService {
  bool get isReady;

  Future<PushNotificationPlatformStartResult> start({
    required PushNotificationOpenHandler onOpened,
    required PushNotificationTokenRefreshHandler onTokenRefresh,
  });

  Future<String?> resolvePushToken(String? pushTokenOverride);

  Future<String> installationId();

  PushDevicePlatform devicePlatform();

  Future<void> dispose();
}

class FirebasePushNotificationPlatformService
    implements PushNotificationPlatformService {
  FirebasePushNotificationPlatformService({
    required SharedPreferences preferences,
    required FirebaseAppInitializer firebaseInitializer,
    required PushNotificationInboxRepository inboxRepository,
    required AppErrorReporter errorReporter,
    FirebaseMessaging? messaging,
    Stream<RemoteMessage>? foregroundMessages,
    Stream<RemoteMessage>? openedMessages,
    FlutterLocalNotificationsPlugin? localNotifications,
  }) : _preferences = preferences,
       _firebaseInitializer = firebaseInitializer,
       _inboxRepository = inboxRepository,
       _errorReporter = errorReporter,
       _messagingOverride = messaging,
       _foregroundMessagesOverride = foregroundMessages,
       _openedMessagesOverride = openedMessages,
       _localNotificationPresenter = PushLocalNotificationPresenter(
         localNotifications: localNotifications,
       );

  final SharedPreferences _preferences;
  final FirebaseAppInitializer _firebaseInitializer;
  final PushNotificationInboxRepository _inboxRepository;
  final AppErrorReporter _errorReporter;
  final FirebaseMessaging? _messagingOverride;

  /// `FirebaseMessaging.onMessage` unless a test gives its own.
  final Stream<RemoteMessage>? _foregroundMessagesOverride;

  /// `FirebaseMessaging.onMessageOpenedApp` unless a test gives its own.
  final Stream<RemoteMessage>? _openedMessagesOverride;
  final PushLocalNotificationPresenter _localNotificationPresenter;

  FirebaseMessaging? _messagingInstance;
  FirebasePushDeviceRegistration? _deviceRegistrationInstance;
  StreamSubscription<RemoteMessage>? _foregroundMessageSubscription;
  StreamSubscription<RemoteMessage>? _openedMessageSubscription;
  StreamSubscription<String>? _tokenRefreshSubscription;
  PushNotificationOpenHandler? _onOpened;
  Future<PushNotificationPlatformStartResult>? _start;
  bool _ready = false;

  @override
  bool get isReady => _ready;

  FirebaseMessaging get _messaging =>
      _messagingOverride ?? (_messagingInstance ??= FirebaseMessaging.instance);

  FirebasePushDeviceRegistration get _deviceRegistration =>
      _deviceRegistrationInstance ??= FirebasePushDeviceRegistration(
        messaging: _messaging,
        preferences: _preferences,
      );

  /// Starts once; a start under way or done is shared. A start that throws
  /// leaves nothing subscribed and is not kept, so the next call starts
  /// again. Without Firebase configured push stays unsupported.
  @override
  Future<PushNotificationPlatformStartResult> start({
    required PushNotificationOpenHandler onOpened,
    required PushNotificationTokenRefreshHandler onTokenRefresh,
  }) async {
    _onOpened = onOpened;
    if (kIsWeb) {
      return const PushNotificationPlatformStartResult.unsupported();
    }
    final start = _start ??= _startOnce(onTokenRefresh);
    try {
      return await start;
    } catch (_) {
      // Rethrown for the caller to record; the next start runs again.
      if (identical(_start, start)) {
        _start = null;
      }
      rethrow;
    }
  }

  Future<PushNotificationPlatformStartResult> _startOnce(
    PushNotificationTokenRefreshHandler onTokenRefresh,
  ) async {
    try {
      await _firebaseInitializer.ensureInitialized();
    } on FirebaseSetupException {
      return const PushNotificationPlatformStartResult.unsupported(
        setupError:
            'Firebase is not configured. Run "flutterfire configure" and '
            'replace lib/firebase_options.dart with generated values.',
      );
    }

    try {
      await _localNotificationPresenter.createChannel();
      await _messaging.setForegroundNotificationPresentationOptions(
        alert: false,
        badge: true,
        sound: true,
      );

      _foregroundMessageSubscription =
          (_foregroundMessagesOverride ?? FirebaseMessaging.onMessage).listen((
            message,
          ) {
            unawaited(_recordAndShowForegroundMessage(message));
          });
      _openedMessageSubscription =
          (_openedMessagesOverride ?? FirebaseMessaging.onMessageOpenedApp)
              .listen(_handleOpenedMessage);
      _tokenRefreshSubscription = _messaging.onTokenRefresh.listen((token) {
        unawaited(onTokenRefresh(token));
      });

      final initialMessage = await _messaging.getInitialMessage();
      if (initialMessage != null) {
        _handleOpenedMessage(initialMessage);
      }
    } catch (_) {
      // Nothing stays half subscribed before the error goes to the caller.
      await _cancelSubscriptions();
      rethrow;
    }

    _ready = true;
    return const PushNotificationPlatformStartResult(supported: true);
  }

  @override
  Future<String?> resolvePushToken(String? pushTokenOverride) {
    return _deviceRegistration.resolvePushToken(pushTokenOverride);
  }

  @override
  Future<String> installationId() {
    return _deviceRegistration.installationId();
  }

  /// A push that arrives while the App is open: kept unread for its account
  /// and shown, naming the item it was kept as so a tap marks it read.
  /// Never throws: nothing awaits it.
  Future<void> _recordAndShowForegroundMessage(RemoteMessage message) async {
    final kept = await _record(
      message,
      context: 'keeping a push shown while the App is open',
    );
    try {
      await _localNotificationPresenter.showForegroundNotification(
        message,
        kept: kept,
      );
    } catch (error, stack) {
      // The local notifications plugin failed: the push stays in the inbox
      // without its banner.
      _errorReporter.reportUnlessExpected(
        error,
        stack,
        context: 'showing a push while the App is open',
      );
    }
  }

  /// A push opened from the system tray: kept for its account, and handed
  /// on with its screen and backend inbox item even when it is not kept.
  void _handleOpenedMessage(RemoteMessage message) {
    unawaited(
      _record(
        message,
        markRead: true,
        context: 'keeping a push opened from the system tray',
      ),
    );
    final data = message.data.map(
      (key, value) => MapEntry(key, value.toString()),
    );
    _onOpened?.call((
      route: routeFromPushData(data),
      backendItem: backendInboxItemOfPush(data),
    ));
  }

  /// Keeps [message] in the local inbox. Local storage that fails is
  /// reported and the push is not kept (null): it is still shown and its
  /// screen still opens.
  Future<RecordedPushNotification?> _record(
    RemoteMessage message, {
    bool markRead = false,
    required String context,
  }) async {
    try {
      return await _inboxRepository.recordRemoteMessage(
        message,
        markRead: markRead,
      );
    } catch (error, stack) {
      _errorReporter.report(error, stack, context: context);
      return null;
    }
  }

  @override
  PushDevicePlatform devicePlatform() {
    return FirebasePushDeviceRegistration.devicePlatform();
  }

  @override
  Future<void> dispose() async {
    await _cancelSubscriptions();
    _start = null;
    _ready = false;
  }

  Future<void> _cancelSubscriptions() async {
    await _foregroundMessageSubscription?.cancel();
    await _openedMessageSubscription?.cancel();
    await _tokenRefreshSubscription?.cancel();
    _foregroundMessageSubscription = null;
    _openedMessageSubscription = null;
    _tokenRefreshSubscription = null;
  }
}
