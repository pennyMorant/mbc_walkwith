import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/core/identity/external_user_identity_repository.dart';
import 'package:mbc_walkwith/core/localization/app_content_locale.dart';
import 'package:mbc_walkwith/core/providers/provider_retry.dart';
import 'package:mbc_walkwith/features/sermons/data/sermon_discussion_guide_repository.dart';
import 'package:mbc_walkwith/features/sermons/domain/sermon_discussion_guide.dart';
import 'package:mbc_walkwith/features/sermons/presentation/widgets/sermon_discussion_guide_section.dart';
import 'package:mbc_walkwith/features/sermons/presentation/widgets/sermon_discussion_response_sheet.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:mbc_walkwith/shared/widgets/app_button.dart';
import 'package:mbc_walkwith/shared/widgets/app_chip.dart';
import 'package:mbc_walkwith/theme/app_theme.dart';

import 'member_session_test_support.dart';

void main() {
  testWidgets('shows a retryable guide error on a narrow screen', (
    tester,
  ) async {
    final repository = _RetryDiscussionGuideRepository();
    await tester.binding.setSurfaceSize(const Size(320, 640));
    addTearDown(() => tester.binding.setSurfaceSize(null));

    await tester.pumpWidget(
      ProviderScope(
        retry: (_, _) => null,
        overrides: [
          sermonDiscussionGuideRepositoryProvider.overrideWithValue(repository),
        ],
        child: MaterialApp(
          locale: const Locale('es'),
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          theme: AppTheme.build(null, Brightness.light),
          builder: (context, child) => MediaQuery(
            data: MediaQuery.of(context)
                .copyWith(textScaler: const TextScaler.linear(1.3)),
            child: child!,
          ),
          home: const Scaffold(
            body: SingleChildScrollView(
              child: SermonDiscussionGuideSection(sermonId: 'sermon-1'),
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    final message = find.text('No se pudo cargar la guía de discusión.');
    final retry = find.byType(AppButton);
    expect(message, findsOneWidget);
    expect(retry, findsOneWidget);
    expect(
      tester.getTopLeft(retry).dy,
      greaterThan(tester.getBottomLeft(message).dy),
    );
    expect(tester.takeException(), isNull);

    await tester.tap(find.text('Reintentar'));
    await tester.pumpAndSettle();

    expect(repository.loadCount, 2);
    expect(message, findsNothing);
    expect(tester.takeException(), isNull);
  });

  testWidgets('keeps the guide when it cannot load in a new App language', (
    tester,
  ) async {
    final repository = _OfflineAfterFirstGuideRepository();
    await tester.pumpWidget(
      ProviderScope(
        retry: appProviderRetry,
        overrides: [
          appErrorReporterProvider.overrideWithValue(
            LocalAppErrorReporter(logToConsole: false),
          ),
          sermonDiscussionGuideRepositoryProvider.overrideWithValue(repository),
        ],
        child: MaterialApp(
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          home: const Scaffold(
            body: SingleChildScrollView(
              child: SermonDiscussionGuideSection(sermonId: 'sermon-1'),
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text(_guide.title), findsOneWidget);

    // The device language changes while the App is offline.
    ProviderScope.containerOf(tester.element(find.byType(Scaffold)))
        .read(appContentLocaleProvider.notifier)
        .followDeviceLocales(const [Locale('ja'), Locale('es')]);
    // The refresh and both automatic retries fail.
    for (var step = 0; step < 6; step += 1) {
      await tester.pump(const Duration(milliseconds: 500));
      expect(find.text(_guide.title), findsOneWidget, reason: 'step $step');
    }
    await tester.pumpAndSettle();

    expect(repository.loadCount, 4);
    expect(find.text(_guide.title), findsOneWidget);
    expect(find.text('Could not load the discussion guide.'), findsNothing);
  });

  testWidgets('stacks guide title and privacy label for larger text', (
    tester,
  ) async {
    await tester.binding.setSurfaceSize(const Size(320, 760));
    addTearDown(() => tester.binding.setSurfaceSize(null));

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          sermonDiscussionGuideRepositoryProvider.overrideWithValue(
            _StaticDiscussionGuideRepository(_guide),
          ),
        ],
        child: MaterialApp(
          locale: const Locale('es'),
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          theme: AppTheme.build(null, Brightness.light),
          builder: (context, child) => MediaQuery(
            data: MediaQuery.of(context)
                .copyWith(textScaler: const TextScaler.linear(1.3)),
            child: child!,
          ),
          home: const Scaffold(
            body: SingleChildScrollView(
              child: SermonDiscussionGuideSection(sermonId: 'sermon-1'),
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    final title = find.text(_guide.title);
    final privacy = find.byType(AppChip).first;
    expect(
      tester.getTopLeft(privacy).dy,
      greaterThan(tester.getBottomLeft(title).dy),
    );
    expect(tester.takeException(), isNull);
  });

  testWidgets('labels every discussion question type', (tester) async {
    const labels = {
      SermonDiscussionQuestionType.observation: 'Observe',
      SermonDiscussionQuestionType.interpretation: 'Interpret',
      SermonDiscussionQuestionType.application: 'Apply',
      SermonDiscussionQuestionType.prayer: 'Pray',
      SermonDiscussionQuestionType.action: 'Act',
    };
    expect(labels.keys, unorderedEquals(SermonDiscussionQuestionType.values));
    final guide = SermonDiscussionGuide(
      id: _guide.id,
      sermonId: _guide.sermonId,
      title: _guide.title,
      summary: _guide.summary,
      status: _guide.status,
      audienceType: _guide.audienceType,
      audienceId: null,
      questions: [
        for (final type in labels.keys)
          SermonDiscussionQuestion(
            id: 'q-${type.name}',
            type: type,
            prompt: 'Prompt ${type.name}',
            sort: type.index,
            startSeconds: null,
          ),
      ],
      actionSteps: const [],
      prayerPrompts: const [],
      publishedAt: _guide.publishedAt,
      createdAt: _guide.createdAt,
      updatedAt: _guide.updatedAt,
    );

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          sermonDiscussionGuideRepositoryProvider.overrideWithValue(
            _StaticDiscussionGuideRepository(guide),
          ),
        ],
        child: MaterialApp(
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          theme: AppTheme.build(null, Brightness.light),
          home: const Scaffold(
            body: SingleChildScrollView(
              child: SermonDiscussionGuideSection(sermonId: 'sermon-1'),
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    for (final entry in labels.entries) {
      expect(
        find.widgetWithText(AppChip, entry.value),
        findsOneWidget,
        reason: entry.key.name,
      );
    }
  });

  testWidgets('submits a discussion response only once during rapid taps', (
    tester,
  ) async {
    final repository = _PendingDiscussionGuideRepository();
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          sermonDiscussionGuideRepositoryProvider.overrideWithValue(repository),
          memberSessionOverride(null),
          externalUserIdProvider.overrideWith((ref) async => 'ext_test'),
        ],
        child: MaterialApp(
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          home: Scaffold(body: SermonDiscussionResponseSheet(guide: _guide)),
        ),
      ),
    );

    await tester.enterText(find.byType(TextField), 'A private response');
    final submitButton = find.text('Submit');
    await tester.tap(submitButton);
    await tester.tap(submitButton);

    expect(repository.createCount, 1);

    repository.pending.completeError(StateError('test failure'));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
  });

  // zod counts UTF-16 code units: each 🙏 is two, so the longer text fits
  // the field's character counter and the backend would still refuse it.
  testWidgets('a response too long to send sends nothing and says so in the '
      'sheet', (tester) async {
    final repository = _PendingDiscussionGuideRepository();
    await tester.pumpWidget(_responseSheetApp(repository));

    await tester.enterText(find.byType(TextField), '🙏' * 2501);
    await tester.tap(find.text('Submit'));
    await tester.pumpAndSettle();

    expect(repository.createCount, 0);
    expect(
      find.text(
        lookupAppLocalizations(const Locale('en')).textTooLongError(5000),
      ),
      findsOneWidget,
    );

    await tester.enterText(find.byType(TextField), '🙏' * 2500);
    await tester.tap(find.text('Submit'));
    await tester.pump();

    expect(repository.createCount, 1);
    expect(repository.content, '🙏' * 2500);
    repository.pending.completeError(StateError('test failure'));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
  });

  testWidgets('response sheet scrolls above the keyboard with larger text', (
    tester,
  ) async {
    await tester.binding.setSurfaceSize(const Size(320, 640));
    tester.view.viewInsets = const FakeViewPadding(bottom: 260);
    addTearDown(() => tester.binding.setSurfaceSize(null));
    addTearDown(tester.view.resetViewInsets);

    await tester.pumpWidget(
      ProviderScope(
        child: MaterialApp(
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          builder: (context, child) => MediaQuery(
            data: MediaQuery.of(context)
                .copyWith(textScaler: const TextScaler.linear(1.5)),
            child: child!,
          ),
          home: Scaffold(body: SermonDiscussionResponseSheet(guide: _guide)),
        ),
      ),
    );
    await tester.pumpAndSettle();

    final submitButton = find.text('Submit');
    await tester.ensureVisible(submitButton);
    await tester.pumpAndSettle();

    expect(submitButton, findsOneWidget);
    expect(tester.takeException(), isNull);
  });
}

Widget _responseSheetApp(SermonDiscussionGuideRepository repository) {
  return ProviderScope(
    overrides: [
      sermonDiscussionGuideRepositoryProvider.overrideWithValue(repository),
      memberSessionOverride(null),
      externalUserIdProvider.overrideWith((ref) async => 'ext_test'),
    ],
    child: MaterialApp(
      localizationsDelegates: AppLocalizations.localizationsDelegates,
      supportedLocales: AppLocalizations.supportedLocales,
      home: Scaffold(body: SermonDiscussionResponseSheet(guide: _guide)),
    ),
  );
}

final _guide = SermonDiscussionGuide(
  id: 'guide-1',
  sermonId: 'sermon-1',
  title: 'Discussion guide',
  summary: '',
  status: SermonDiscussionGuideStatus.published,
  audienceType: SermonDiscussionAudienceType.public,
  audienceId: null,
  questions: const [],
  actionSteps: const [],
  prayerPrompts: const [],
  publishedAt: DateTime.utc(2026, 7, 13),
  createdAt: DateTime.utc(2026, 7, 13),
  updatedAt: DateTime.utc(2026, 7, 13),
);

class _RetryDiscussionGuideRepository
    implements SermonDiscussionGuideRepository {
  int loadCount = 0;

  @override
  Future<SermonDiscussionGuide?> getGuideForSermon(String sermonId) async {
    loadCount += 1;
    if (loadCount == 1) {
      throw const FormatException('Malformed public discussion guide.');
    }
    return null;
  }

  @override
  Future<SermonDiscussionResponse> createResponse({
    required String clientRequestId,
    required String guideId,
    required SermonDiscussionIdentity identity,
    required String content,
    String? questionId,
  }) {
    throw UnimplementedError();
  }
}

/// Answers once, then the network is gone.
class _OfflineAfterFirstGuideRepository
    implements SermonDiscussionGuideRepository {
  int loadCount = 0;

  @override
  Future<SermonDiscussionGuide?> getGuideForSermon(String sermonId) async {
    loadCount += 1;
    if (loadCount > 1) {
      throw const ApiError(
        message: 'Failed host lookup',
        code: ApiError.networkRequestFailedCode,
        category: ApiErrorCategory.network,
        retryable: true,
      );
    }
    return _guide;
  }

  @override
  Future<SermonDiscussionResponse> createResponse({
    required String clientRequestId,
    required String guideId,
    required SermonDiscussionIdentity identity,
    required String content,
    String? questionId,
  }) {
    throw UnimplementedError();
  }
}

class _PendingDiscussionGuideRepository
    implements SermonDiscussionGuideRepository {
  final pending = Completer<SermonDiscussionResponse>();
  int createCount = 0;
  String? content;

  @override
  Future<SermonDiscussionResponse> createResponse({
    required String clientRequestId,
    required String guideId,
    required SermonDiscussionIdentity identity,
    required String content,
    String? questionId,
  }) {
    createCount += 1;
    this.content = content;
    return pending.future;
  }

  @override
  Future<SermonDiscussionGuide?> getGuideForSermon(String sermonId) async {
    return null;
  }
}

class _StaticDiscussionGuideRepository
    implements SermonDiscussionGuideRepository {
  const _StaticDiscussionGuideRepository(this.guide);

  final SermonDiscussionGuide guide;

  @override
  Future<SermonDiscussionResponse> createResponse({
    required String clientRequestId,
    required String guideId,
    required SermonDiscussionIdentity identity,
    required String content,
    String? questionId,
  }) {
    throw UnimplementedError();
  }

  @override
  Future<SermonDiscussionGuide?> getGuideForSermon(String sermonId) async {
    return guide;
  }
}
