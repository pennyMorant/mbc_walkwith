import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/core/settings/app_settings.dart';
import 'package:mbc_walkwith/core/settings/app_settings_repository.dart';
import 'package:mbc_walkwith/features/care/data/care_repository.dart';
import 'package:mbc_walkwith/features/care/domain/care_request.dart';
import 'package:mbc_walkwith/features/care/presentation/widgets/care_request_sheet.dart';
import 'package:mbc_walkwith/features/life/data/life_repository.dart';
import 'package:mbc_walkwith/features/life/presentation/life_prayer_page.dart';
import 'package:mbc_walkwith/features/prayer/data/prayer_repository.dart';
import 'package:mbc_walkwith/features/prayer/domain/prayer_feed.dart';
import 'package:mbc_walkwith/features/prayer/domain/prayer_request.dart';
import 'package:mbc_walkwith/features/prayer/presentation/widgets/prayer_request_sheet.dart';
import 'package:mbc_walkwith/features/serving/data/serving_repository.dart';
import 'package:mbc_walkwith/features/serving/domain/serving_availability.dart';
import 'package:mbc_walkwith/features/serving/presentation/widgets/serving_availability_sheet.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:mbc_walkwith/l10n/app_localizations_en.dart';
import 'package:mbc_walkwith/shared/widgets/app_button.dart';
import 'package:mbc_walkwith/theme/app_theme.dart';

import 'life_test_fakes.dart';
import 'member_session_test_support.dart';

void main() {
  testWidgets('prayer submission ignores rapid duplicate taps', (tester) async {
    final repository = _PendingPrayerRepository();
    await tester.pumpWidget(
      _testApp(
        overrides: [
          prayerRepositoryProvider.overrideWithValue(repository),
          memberSessionOverride(null),
        ],
        child: const PrayerRequestSheet(),
      ),
    );
    await tester.pumpAndSettle();

    final fields = find.byType(TextField);
    await tester.enterText(fields.at(0), 'Prayer title');
    await tester.enterText(fields.at(1), 'Please pray for this request.');
    final submit = find.text('Submit');
    await tester.tap(submit);
    await tester.tap(submit);

    expect(repository.submitCount, 1);

    repository.pending.completeError(StateError('test failure'));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
  });

  testWidgets('the prayer form waits for session restore, then the member', (
    tester,
  ) async {
    final restore = Completer<MemberSession?>();
    final repository = _PendingPrayerRepository();
    await tester.pumpWidget(
      _testApp(
        overrides: [
          prayerRepositoryProvider.overrideWithValue(repository),
          memberSessionProvider.overrideWith(
            () => ControlledMemberSessionNotifier(restore.future),
          ),
        ],
        child: const PrayerRequestSheet(),
      ),
    );

    // Neither the guest form (copy and name field) nor a submit yet.
    final fields = find.byType(TextField);
    expect(find.textContaining('submit as a guest'), findsNothing);
    expect(fields, findsNWidgets(2));
    await tester.enterText(fields.at(0), 'Prayer title');
    await tester.enterText(fields.at(1), 'Please pray for this request.');
    await tester.tap(find.text('Submit'));
    await tester.pump();
    expect(repository.submitCount, 0);

    restore.complete(_memberSession);
    await tester.pump();
    expect(find.textContaining('linked to your member profile'), findsOne);
    await tester.tap(find.text('Submit'));
    await tester.pump();

    expect(repository.submitCount, 1);
    expect(repository.lastSessionToken, 'member-token');
    repository.pending.completeError(StateError('test failure'));
    await tester.pumpAndSettle();
  });

  testWidgets(
    'a failed restore shows the restore error in the prayer and care forms, '
    'and their retry restores the session again',
    (tester) async {
      for (final sheet in const <Widget>[
        PrayerRequestSheet(),
        CareRequestSheet(),
      ]) {
        var restores = 0;
        await tester.pumpWidget(
          _testApp(
            overrides: [
              memberSessionOverrideWith(() {
                restores += 1;
                if (restores == 1) {
                  throw StateError('Secure storage cannot be read.');
                }
                return null;
              }),
            ],
            child: sheet,
          ),
        );
        await tester.pumpAndSettle();

        expect(find.byType(LinearProgressIndicator), findsNothing);
        expect(
          find.text('Try again to load your account on this device.'),
          findsOneWidget,
        );

        await tester.tap(find.text('Retry'));
        await tester.pumpAndSettle();

        expect(restores, 2);
        expect(
          find.text('Try again to load your account on this device.'),
          findsNothing,
        );
        await tester.pumpWidget(const SizedBox());
      }
    },
  );

  testWidgets('a guest prayer form asks for a name', (tester) async {
    await tester.pumpWidget(
      _testApp(
        overrides: [memberSessionOverride(null)],
        child: const PrayerRequestSheet(),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.textContaining('submit as a guest'), findsOneWidget);
    expect(find.byType(TextField), findsNWidgets(3));
  });

  testWidgets('the care form stays disabled while the session restores', (
    tester,
  ) async {
    final restore = Completer<MemberSession?>();
    await tester.pumpWidget(
      _testApp(
        overrides: [
          memberSessionProvider.overrideWith(
            () => ControlledMemberSessionNotifier(restore.future),
          ),
        ],
        child: const CareRequestSheet(),
      ),
    );
    await tester.pump();

    AppButton submit() =>
        tester.widget(find.widgetWithText(AppButton, 'Request care'));
    expect(
      find.text('Sign in as a member to request pastoral care.'),
      findsNothing,
    );
    expect(submit().onPressed, isNull);

    restore.complete(_memberSession);
    await tester.pumpAndSettle();
    expect(submit().onPressed, isNotNull);
  });

  testWidgets('care submission ignores rapid duplicate taps', (tester) async {
    final repository = _PendingCareRepository();
    await tester.pumpWidget(
      _testApp(
        overrides: [
          careRepositoryProvider.overrideWithValue(repository),
          memberSessionOverride(_memberSession),
        ],
        child: const CareRequestSheet(),
      ),
    );
    await tester.pumpAndSettle();

    final fields = find.byType(TextField);
    await tester.enterText(fields.at(0), 'Care title');
    await tester.enterText(fields.at(1), 'I would appreciate a call.');
    final submit = find.text('Request care');
    await tester.tap(submit);
    await tester.tap(submit);

    expect(repository.submitCount, 1);

    repository.pending.completeError(StateError('test failure'));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
  });

  testWidgets('availability submission ignores rapid duplicate taps', (
    tester,
  ) async {
    final repository = _PendingServingRepository();
    await tester.pumpWidget(
      _testApp(
        overrides: [
          servingRepositoryProvider.overrideWithValue(repository),
          memberSessionOverride(_memberSession),
        ],
        child: const ServingAvailabilitySheet(),
      ),
    );
    await tester.pumpAndSettle();

    final save = find.text('Save availability');
    await tester.ensureVisible(save);
    await tester.tap(save);
    await tester.tap(save);
    // Saving waits for the member before it reaches the repository.
    await tester.pump();

    expect(repository.createCount, 1);

    repository.pending.completeError(StateError('test failure'));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
  });

  // zod counts UTF-16 code units: each 🙏 is two, so these texts fit the
  // fields' character counters and the backend would still refuse them.
  testWidgets('a prayer title too long to send sends nothing and says so', (
    tester,
  ) async {
    final repository = _PendingPrayerRepository();
    await tester.pumpWidget(
      _testApp(
        overrides: [
          prayerRepositoryProvider.overrideWithValue(repository),
          memberSessionOverride(null),
        ],
        child: const PrayerRequestSheet(),
      ),
    );
    await tester.pumpAndSettle();

    final fields = find.byType(TextField);
    await tester.enterText(fields.at(0), '🙏' * 101);
    await tester.enterText(fields.at(1), 'Please pray for this request.');
    await tester.tap(find.text('Submit'));
    await tester.pumpAndSettle();

    expect(repository.submitCount, 0);
    expect(find.text(_l10n.textTooLongError(200)), findsOneWidget);
  });

  testWidgets('a care request too long to send sends nothing and says so', (
    tester,
  ) async {
    final repository = _PendingCareRepository();
    await tester.pumpWidget(
      _testApp(
        overrides: [
          careRepositoryProvider.overrideWithValue(repository),
          memberSessionOverride(_memberSession),
        ],
        child: const CareRequestSheet(),
      ),
    );
    await tester.pumpAndSettle();

    final fields = find.byType(TextField);
    await tester.enterText(fields.at(0), 'Care title');
    await tester.enterText(fields.at(1), '🙏' * 1501);
    await tester.tap(find.text('Request care'));
    await tester.pumpAndSettle();

    expect(repository.submitCount, 0);
    expect(find.text(_l10n.textTooLongError(3000)), findsOneWidget);
  });

  testWidgets('an availability note too long to send sends nothing and says '
      'so', (tester) async {
    final repository = _PendingServingRepository();
    await tester.pumpWidget(
      _testApp(
        overrides: [
          servingRepositoryProvider.overrideWithValue(repository),
          memberSessionOverride(_memberSession),
        ],
        child: const ServingAvailabilitySheet(),
      ),
    );
    await tester.pumpAndSettle();

    await tester.enterText(find.byType(TextField), '🙏' * 251);
    final save = find.text('Save availability');
    await tester.ensureVisible(save);
    await tester.tap(save);
    await tester.pumpAndSettle();

    expect(repository.createCount, 0);
    expect(find.text(_l10n.textTooLongError(500)), findsOneWidget);
  });

  testWidgets('care form fits Spanish large text with the keyboard open', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(320, 760);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      _testApp(
        locale: const Locale('es'),
        textScaler: const TextScaler.linear(1.3),
        viewInsets: const EdgeInsets.only(bottom: 280),
        overrides: [memberSessionOverride(_memberSession)],
        child: const CareRequestSheet(),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Solicitar cuidado'), findsOneWidget);
    expect(find.text('Solo pastoral'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('prayer actions fit Spanish large text on a small screen', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(320, 480);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      _testApp(
        locale: const Locale('es'),
        textScaler: const TextScaler.linear(1.3),
        overrides: [
          memberSessionOverride(_memberSession),
          appSettingsProvider.overrideWith((ref) async => AppSettings.defaults),
          lifeRepositoryProvider.overrideWithValue(FakeLifeRepository()),
          prayerRepositoryProvider.overrideWithValue(FakePrayerRepository()),
          careRepositoryProvider.overrideWithValue(FakeCareRepository()),
        ],
        child: const LifePrayerPage(),
      ),
    );
    await tester.pumpAndSettle();

    // The prayer and care requests, both "Enviar solicitud" in Spanish.
    expect(
      find.widgetWithText(AppButton, 'Enviar solicitud'),
      findsNWidgets(2),
    );
    expect(tester.takeException(), isNull);
  });
}

final _l10n = AppLocalizationsEn();

Widget _testApp({
  required Widget child,
  List<Override> overrides = const [],
  Locale locale = const Locale('en'),
  TextScaler textScaler = TextScaler.noScaling,
  EdgeInsets viewInsets = EdgeInsets.zero,
}) {
  return ProviderScope(
    overrides: overrides,
    child: MaterialApp(
      locale: locale,
      localizationsDelegates: AppLocalizations.localizationsDelegates,
      supportedLocales: AppLocalizations.supportedLocales,
      theme: AppTheme.build(null, Brightness.light),
      builder: (context, appChild) => MediaQuery(
        data: MediaQuery.of(context)
            .copyWith(textScaler: textScaler, viewInsets: viewInsets),
        child: appChild!,
      ),
      home: Scaffold(body: child),
    ),
  );
}

class _PendingPrayerRepository implements PrayerRepository {
  final pending = Completer<PrayerRequest>();
  int submitCount = 0;
  String? lastSessionToken;
  String? lastSubmitterName;

  @override
  Future<List<PrayerRequest>> fetchOwnRequests(MemberSession session) async =>
      const [];

  @override
  Future<PrayerRequestPage> fetchPublicRequests({String? cursor}) async =>
      const PrayerRequestPage(items: [], nextCursor: null);

  @override
  Future<PrayerRequestPage> fetchSharedRequests(
    MemberSession session, {
    String? cursor,
  }) async => const PrayerRequestPage(items: [], nextCursor: null);

  @override
  Future<PrayerRequest> submitRequest({
    required String clientRequestId,
    required String title,
    required String body,
    required PrayerVisibility visibility,
    String? submitterName,
    MemberSession? session,
  }) {
    submitCount += 1;
    lastSessionToken = session?.accessToken;
    lastSubmitterName = submitterName;
    return pending.future;
  }
}

class _PendingCareRepository implements CareRepository {
  final pending = Completer<CareRequest>();
  int submitCount = 0;

  @override
  Future<List<CareRequest>> fetchMine(MemberSession session) async => const [];

  @override
  Future<CareRequest> submitRequest({
    required MemberSession session,
    required String clientRequestId,
    required String title,
    required String body,
    required CarePrivacyLevel privacyLevel,
  }) {
    submitCount += 1;
    return pending.future;
  }
}

class _PendingServingRepository extends FakeServingRepository {
  final pending = Completer<ServingAvailability>();
  int createCount = 0;

  @override
  Future<ServingAvailability> createAvailability(
    ServingAvailabilityDraft draft,
    MemberSession session, {
    required String clientRequestId,
  }) {
    createCount += 1;
    return pending.future;
  }
}

const _memberSession = MemberSession(
  accessToken: 'member-token',
  member: MemberProfile(
    id: 'member-1',
    email: 'member@example.com',
    displayName: 'Member',
    roles: [MemberRole.member],
    appLocale: 'en',
    fellowshipGroupId: null,
    notificationSettings: MemberNotificationSettings.defaults,
  ),
);
