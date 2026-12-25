import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart' show Override;
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/core/api/submission_id.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/core/platform/external_link_service.dart';
import 'package:mbc_walkwith/core/settings/app_settings.dart';
import 'package:mbc_walkwith/core/settings/app_settings_repository.dart';
import 'package:mbc_walkwith/features/care/data/care_repository.dart';
import 'package:mbc_walkwith/features/giving/application/giving_checkout_actions.dart';
import 'package:mbc_walkwith/features/giving/data/giving_repository.dart';
import 'package:mbc_walkwith/features/giving/domain/giving_record.dart';
import 'package:mbc_walkwith/features/giving/presentation/widgets/giving_checkout_card.dart';
import 'package:mbc_walkwith/features/life/data/life_repository.dart';
import 'package:mbc_walkwith/features/life/presentation/life_prayer_page.dart';
import 'package:mbc_walkwith/features/prayer/application/prayer_actions.dart';
import 'package:mbc_walkwith/features/prayer/data/prayer_repository.dart';
import 'package:mbc_walkwith/features/prayer/domain/prayer_feed.dart';
import 'package:mbc_walkwith/features/prayer/domain/prayer_request.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:mbc_walkwith/shared/widgets/app_button.dart';
import 'package:mbc_walkwith/theme/app_theme.dart';

import 'life_test_fakes.dart';
import 'member_session_test_support.dart';

void main() {
  test('a prayer request refused because prayer is off reads the public '
      'settings again; other refusals do not', () async {
    final settings = _SettingsRepository();
    final prayers = _PrayerRepository();
    final container = ProviderContainer.test(
      overrides: [
        appSettingsRepositoryProvider.overrideWithValue(settings),
        prayerRepositoryProvider.overrideWithValue(prayers),
        memberSessionOverride(lifeTestMember),
      ],
    );
    container.listen(appSettingsProvider, (_, _) {});
    final first = await container.read(appSettingsProvider.future);
    expect(first.prayerEnabled, isTrue);

    Future<void> submit() => container
        .read(prayerActionsProvider)
        .submit(
          submission: SubmissionId(),
          title: 'Synthetic title',
          body: 'Synthetic prayer.',
          visibility: PrayerVisibility.private,
        );

    prayers.writeError = _otherRefusal;
    await expectLater(submit(), throwsA(same(_otherRefusal)));
    await container.read(appSettingsProvider.future);
    expect(settings.reads, 1);

    settings.prayerEnabled = false;
    prayers.writeError = _prayerDisabled;
    await expectLater(submit(), throwsA(same(_prayerDisabled)));
    final refreshed = await container.read(appSettingsProvider.future);
    expect(settings.reads, 2);
    expect(refreshed.prayerEnabled, isFalse);
  });

  test('a giving checkout refused because giving is off reads the public '
      'settings again, opens nothing and reports nothing', () async {
    final settings = _SettingsRepository();
    final reporter = LocalAppErrorReporter(logToConsole: false);
    final links = _ExternalLinkService();
    final container = ProviderContainer.test(
      overrides: [
        appErrorReporterProvider.overrideWithValue(reporter),
        appSettingsRepositoryProvider.overrideWithValue(settings),
        givingRepositoryProvider.overrideWithValue(_GivingRepository()),
        externalLinkServiceProvider.overrideWithValue(links),
        memberSessionOverride(lifeTestMember),
      ],
    );
    container.listen(appSettingsProvider, (_, _) {});
    await container.read(appSettingsProvider.future);

    settings.givingEnabled = false;
    await expectLater(
      container
          .read(givingCheckoutActionsProvider)
          .startCheckout(fund: _fund, amountCents: 2500),
      throwsA(same(_givingDisabled)),
    );
    final refreshed = await container.read(appSettingsProvider.future);

    expect(settings.reads, 2);
    expect(refreshed.givingEnabled, isFalse);
    expect(links.opened, isEmpty);
    expect(reporter.recentReports, isEmpty);
  });

  testWidgets('a refused prayer request says prayer is turned off, unreported, '
      'and the prayer page drops its submit button', (tester) async {
    final settings = _SettingsRepository();
    final reporter = LocalAppErrorReporter(logToConsole: false);
    final prayers = _PrayerRepository()..writeError = _prayerDisabled;
    await tester.pumpWidget(
      _app(
        locale: const Locale.fromSubtags(
          languageCode: 'zh',
          scriptCode: 'Hans',
        ),
        overrides: [
          appErrorReporterProvider.overrideWithValue(reporter),
          appSettingsRepositoryProvider.overrideWithValue(settings),
          memberSessionOverride(lifeTestMember),
          lifeRepositoryProvider.overrideWithValue(FakeLifeRepository()),
          prayerRepositoryProvider.overrideWithValue(prayers),
          careRepositoryProvider.overrideWithValue(FakeCareRepository()),
        ],
        child: const LifePrayerPage(),
      ),
    );
    await tester.pumpAndSettle();
    final pageSubmit = find.widgetWithIcon(AppButton, Icons.add);
    expect(pageSubmit, findsOneWidget);

    await tester.tap(pageSubmit);
    await tester.pumpAndSettle();
    final fields = find.byType(TextField);
    await tester.enterText(fields.at(0), 'Synthetic title');
    await tester.enterText(fields.at(1), 'Synthetic prayer.');
    settings.prayerEnabled = false;
    await tester.tap(find.widgetWithIcon(AppButton, Icons.send_outlined));
    await tester.pumpAndSettle();

    expect(find.text('此功能目前已关闭。'), findsOneWidget);
    expect(reporter.recentReports, isEmpty);
    expect(settings.reads, 2);

    tester.state<NavigatorState>(find.byType(Navigator)).pop();
    await tester.pumpAndSettle();
    final l10n = AppLocalizations.of(
      tester.element(find.byType(LifePrayerPage)),
    )!;
    expect(pageSubmit, findsNothing);
    expect(find.text(l10n.lifeTabPrayerDisabled), findsOneWidget);
  });

  testWidgets('a refused giving checkout says giving is turned off', (
    tester,
  ) async {
    final settings = _SettingsRepository();
    await tester.pumpWidget(
      _app(
        overrides: [
          appSettingsRepositoryProvider.overrideWithValue(settings),
          memberSessionOverride(lifeTestMember),
          givingRepositoryProvider.overrideWithValue(_GivingRepository()),
          externalLinkServiceProvider.overrideWithValue(_ExternalLinkService()),
        ],
        child: const SingleChildScrollView(child: GivingCheckoutCard()),
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.text('Continue to Stripe'));
    await tester.pumpAndSettle();

    expect(find.text('This feature is currently turned off.'), findsOneWidget);
    expect(find.text('This feature is turned off.'), findsNothing);
  });
}

Widget _app({
  required Widget child,
  required List<Override> overrides,
  Locale locale = const Locale('en'),
}) {
  return ProviderScope(
    retry: (_, _) => null,
    overrides: overrides,
    child: MaterialApp(
      locale: locale,
      localizationsDelegates: AppLocalizations.localizationsDelegates,
      supportedLocales: AppLocalizations.supportedLocales,
      theme: AppTheme.build(null, Brightness.light),
      home: Scaffold(body: child),
    ),
  );
}

ApiError _featureDisabled(String feature, String settingKey) => ApiError(
  message: 'This feature is turned off.',
  statusCode: 409,
  code: ApiError.featureDisabledCode,
  category: ApiErrorCategory.stateConflict,
  sourceLayer: ApiErrorSourceLayer.feature,
  recoverable: true,
  retryable: false,
  evidence: {'feature': feature, 'settingKey': settingKey},
  nextAction: 'refresh',
);

final _prayerDisabled = _featureDisabled('prayer', 'features.prayerEnabled');
final _givingDisabled = _featureDisabled('giving', 'features.givingEnabled');

const _otherRefusal = ApiError(
  message: 'Prayer request not found.',
  statusCode: 404,
  code: 'prayer_request_not_found',
  category: ApiErrorCategory.notFound,
  nextAction: 'refresh',
);

/// Public settings the test turns off, counting how often they are read.
class _SettingsRepository implements AppSettingsRepository {
  bool prayerEnabled = true;
  bool givingEnabled = true;
  int reads = 0;

  @override
  Future<AppSettings> getSettings() async {
    reads += 1;
    return AppSettings(
      churchName: 'Synthetic Church',
      defaultLocale: 'system',
      prayerEnabled: prayerEnabled,
      givingEnabled: givingEnabled,
    );
  }
}

class _PrayerRepository implements PrayerRepository {
  Object writeError = _prayerDisabled;

  @override
  Future<PrayerRequestPage> fetchPublicRequests({String? cursor}) async =>
      const PrayerRequestPage(items: [], nextCursor: null);

  @override
  Future<PrayerRequestPage> fetchSharedRequests(
    MemberSession session, {
    String? cursor,
  }) async => const PrayerRequestPage(items: [], nextCursor: null);

  @override
  Future<List<PrayerRequest>> fetchOwnRequests(MemberSession session) async =>
      const [];

  @override
  Future<PrayerRequest> submitRequest({
    required String clientRequestId,
    required String title,
    required String body,
    required PrayerVisibility visibility,
    String? submitterName,
    MemberSession? session,
  }) async => throw writeError;
}

class _GivingRepository implements GivingRepository {
  @override
  Future<List<GivingFund>> fetchActiveFunds(MemberSession session) async =>
      const [_fund];

  @override
  Future<GivingCheckoutSession> createCheckoutSession({
    required MemberSession session,
    required int amountCents,
    required String category,
    String? fundId,
  }) async => throw _givingDisabled;

  @override
  Future<GivingOverview> fetchMemberOverview(MemberSession session) =>
      throw UnimplementedError();

  @override
  Future<GivingStatementExport> fetchStatementExport({
    required MemberSession session,
    required int year,
  }) => throw UnimplementedError();
}

class _ExternalLinkService extends ExternalLinkService {
  final opened = <String?>[];

  @override
  Future<bool> openExternalUrl(String? url) async {
    opened.add(url);
    return true;
  }
}

const _fund = GivingFund(
  id: 'fund-synthetic',
  code: 'synthetic',
  name: 'Synthetic Fund',
  description: 'Synthetic fund.',
  status: GivingFundStatus.active,
  targetAmountCents: null,
  sort: 1,
);
