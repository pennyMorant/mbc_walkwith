import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/ai/ai_request_contract.dart';
import 'package:mbc_walkwith/core/ai/member_ai_study_response.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/features/sermons/data/sermon_ai_repository.dart';
import 'package:mbc_walkwith/features/sermons/domain/sermon.dart';
import 'package:mbc_walkwith/features/sermons/presentation/widgets/sermon_ai_question_sheet.dart';
import 'package:mbc_walkwith/features/bible/data/ai_study_repository.dart';
import 'package:mbc_walkwith/features/bible/domain/bible_book.dart';
import 'package:mbc_walkwith/features/bible/domain/bible_translation.dart';
import 'package:mbc_walkwith/features/bible/domain/bible_verse.dart';
import 'package:mbc_walkwith/features/bible/presentation/widgets/ai_study_sheet.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:mbc_walkwith/theme/app_theme.dart';

import 'bible_translation_fixtures.dart';
import 'member_session_test_support.dart';

void main() {
  _sheetFailureTests();

  testWidgets(
    'Bible study waits for an explicit request and renders Markdown',
    (tester) async {
      final repository = _ImmediateAiStudyRepository();
      await tester.pumpWidget(
        _localizedApp(
          overrides: [
            memberSessionOverride(_session),
            aiStudyRepositoryProvider.overrideWithValue(repository),
          ],
          child: const AiStudySheet(
            book: _romans,
            chapter: 8,
            verse: _verse,
            translation: testWebTranslation,
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(repository.callCount, 0);
      expect(find.text('Generated heading'), findsNothing);

      await tester.tap(find.text('Generate study help'));
      await tester.pumpAndSettle();

      expect(repository.callCount, 1);
      expect(find.text('Generated heading'), findsOneWidget);
      expect(find.text('Localized safety notice.'), findsOneWidget);
    },
  );

  testWidgets('Sermon Q&A disables submission for an empty question', (
    tester,
  ) async {
    final repository = _ImmediateSermonAiRepository();
    await tester.pumpWidget(
      _localizedApp(
        overrides: [
          memberSessionOverride(_session),
          sermonAiRepositoryProvider.overrideWithValue(repository),
        ],
        child: const SermonAiQuestionSheet(sermon: _sermon),
      ),
    );
    await tester.pumpAndSettle();

    await tester.enterText(find.byType(TextField), '');
    await tester.pump();

    final submitButton = tester.widget<FilledButton>(find.byType(FilledButton));
    expect(submitButton.onPressed, isNull);
    expect(repository.callCount, 0);

    await tester.enterText(find.byType(TextField), 'What is the main point?');
    await tester.pump();
    await tester.tap(find.text('Ask sermon question'));
    await tester.pumpAndSettle();

    expect(repository.callCount, 1);
    expect(find.text('Generated heading'), findsOneWidget);
  });

  testWidgets('disposed study sheets ignore an in-flight response', (
    tester,
  ) async {
    final repository = _PendingAiStudyRepository();
    await tester.pumpWidget(
      _localizedApp(
        overrides: [
          memberSessionOverride(_session),
          aiStudyRepositoryProvider.overrideWithValue(repository),
        ],
        child: const AiStudySheet(
          book: _romans,
          chapter: 8,
          verse: _verse,
          translation: testWebTranslation,
        ),
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.text('Generate study help'));
    await tester.pump();

    await tester.pumpWidget(const MaterialApp(home: SizedBox.shrink()));
    repository.completer.complete(_response);
    await tester.pump();

    expect(tester.takeException(), isNull);
  });

  testWidgets('Bible study ignores a response for an edited question', (
    tester,
  ) async {
    final repository = _PendingAiStudyRepository();
    await tester.pumpWidget(
      _localizedApp(
        overrides: [
          memberSessionOverride(_session),
          aiStudyRepositoryProvider.overrideWithValue(repository),
        ],
        child: const AiStudySheet(
          book: _romans,
          chapter: 8,
          verse: _verse,
          translation: testWebTranslation,
        ),
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.text('Generate study help'));
    await tester.pump();

    await tester.enterText(find.byType(TextField), 'A different question');
    repository.completer.complete(_response);
    await tester.pump();

    expect(find.text('Generated heading'), findsNothing);
    expect(tester.takeException(), isNull);
  });

  testWidgets('Sermon Q&A ignores a response after member sign-out', (
    tester,
  ) async {
    MemberSession? activeSession = _session;
    final repository = _PendingSermonAiRepository();
    await tester.pumpWidget(
      _localizedApp(
        overrides: [
          memberSessionOverrideWith(() => activeSession),
          sermonAiRepositoryProvider.overrideWithValue(repository),
        ],
        child: const SermonAiQuestionSheet(sermon: _sermon),
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.text('Ask sermon question'));
    await tester.pump();

    activeSession = null;
    final container = ProviderScope.containerOf(
      tester.element(find.byType(SermonAiQuestionSheet)),
    );
    container.invalidate(memberSessionProvider);
    await tester.pump();
    await tester.pump();

    repository.completer.complete(_sermonResponse);
    await tester.pump();

    expect(find.text('Generated heading'), findsNothing);
    expect(tester.takeException(), isNull);
  });
}

/// The AI study sheet and the sermon question sheet, each with the
/// repository it asks overridden to fail with [error].
final _sheets =
    <
      ({
        String name,
        String submit,
        String context,
        Override Function(Object) failing,
        Widget sheet,
      })
    >[
      (
        name: 'Bible study',
        submit: 'Generate study help',
        context: 'asking for AI Bible study help',
        failing: (error) =>
            aiStudyRepositoryProvider.overrideWithValue(_FailingAiStudy(error)),
        sheet: const AiStudySheet(
          book: _romans,
          chapter: 8,
          verse: _verse,
          translation: testWebTranslation,
        ),
      ),
      (
        name: 'Sermon Q&A',
        submit: 'Ask sermon question',
        context: 'asking an AI sermon question',
        failing: (error) => sermonAiRepositoryProvider.overrideWithValue(
          _FailingSermonAi(error),
        ),
        sheet: const SermonAiQuestionSheet(sermon: _sermon),
      ),
    ];

void _sheetFailureTests() {
  for (final sheet in _sheets) {
    testWidgets('${sheet.name} offers to restore a failed session restore '
        'instead of asking to sign in', (tester) async {
      var restores = 0;
      await tester.pumpWidget(
        _localizedApp(
          overrides: [
            memberSessionOverrideWith(() {
              restores += 1;
              if (restores == 1) {
                throw const StoredSessionUnreadable('device locked');
              }
              return _session;
            }),
            sheet.failing(const ApiError(message: 'unused')),
          ],
          child: sheet.sheet,
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Sign in required'), findsNothing);
      expect(
        find.text('Try again to load your account on this device.'),
        findsOneWidget,
      );

      await tester.tap(find.text('Retry'));
      await tester.pumpAndSettle();

      expect(restores, 2);
      expect(find.text(sheet.submit), findsOneWidget);
    });

    testWidgets('${sheet.name} reports an answer the App cannot read, '
        'without the question', (tester) async {
      final reporter = LocalAppErrorReporter(logToConsole: false);
      await tester.pumpWidget(
        _localizedApp(
          overrides: [
            appErrorReporterProvider.overrideWithValue(reporter),
            memberSessionOverride(_session),
            sheet.failing(
              // A new error per sheet: each error object is reported once.
              FormatException('${sheet.name} response task does not match.'),
            ),
          ],
          child: sheet.sheet,
        ),
      );
      await tester.pumpAndSettle();
      await tester.enterText(find.byType(TextField), 'Why did Ruth stay?');
      await tester.pump();
      await tester.tap(find.text(sheet.submit));
      await tester.pumpAndSettle();

      expect(
        find.text('AI provider did not respond. Please try again later.'),
        findsOneWidget,
      );
      expect(reporter.recentReports, hasLength(1));
      final report = reporter.recentReports.single;
      expect(report.context, sheet.context);
      expect(report.toLogString(), isNot(contains('Ruth')));
    });

    testWidgets('${sheet.name} shows the backend\'s refusal without '
        'reporting it', (tester) async {
      final reporter = LocalAppErrorReporter(logToConsole: false);
      await tester.pumpWidget(
        _localizedApp(
          overrides: [
            appErrorReporterProvider.overrideWithValue(reporter),
            memberSessionOverride(_session),
            sheet.failing(
              const ApiError(
                message: 'Too many AI requests.',
                code: 'ai_rate_limited',
                statusCode: 429,
              ),
            ),
          ],
          child: sheet.sheet,
        ),
      );
      await tester.pumpAndSettle();
      await tester.tap(find.text(sheet.submit));
      await tester.pumpAndSettle();

      expect(reporter.recentReports, isEmpty);
    });

    testWidgets('${sheet.name} says a question too long to send is too '
        'long, without reporting it', (tester) async {
      final reporter = LocalAppErrorReporter(logToConsole: false);
      await tester.pumpWidget(
        _localizedApp(
          overrides: [
            appErrorReporterProvider.overrideWithValue(reporter),
            memberSessionOverride(_session),
            sheet.failing(const RequestTextTooLong(1000)),
          ],
          child: sheet.sheet,
        ),
      );
      await tester.pumpAndSettle();
      await tester.enterText(find.byType(TextField), 'Why did Ruth stay?');
      await tester.pump();
      await tester.tap(find.text(sheet.submit));
      await tester.pumpAndSettle();

      expect(
        find.text(lookupAppLocalizations(_en).textTooLongError(1000)),
        findsOneWidget,
      );
      expect(reporter.recentReports, isEmpty);
    });
  }
}

const _en = Locale('en');

Widget _localizedApp({
  required List<Override> overrides,
  required Widget child,
}) {
  return ProviderScope(
    overrides: overrides,
    child: MaterialApp(
      localizationsDelegates: AppLocalizations.localizationsDelegates,
      supportedLocales: AppLocalizations.supportedLocales,
      theme: AppTheme.build(null, Brightness.light),
      home: Scaffold(body: child),
    ),
  );
}

class _FailingAiStudy implements AiStudyRepository {
  _FailingAiStudy(this.error);

  final Object error;

  @override
  Future<MemberAiStudyResponse> createBibleStudyHelp({
    required MemberSession session,
    required BibleBook book,
    required int chapter,
    required BibleVerse verse,
    required BibleTranslation translation,
    required String locale,
    required String question,
  }) async {
    throw error;
  }
}

class _FailingSermonAi implements SermonAiRepository {
  _FailingSermonAi(this.error);

  final Object error;

  @override
  Future<MemberAiStudyResponse> askSermonQuestion({
    required MemberSession session,
    required Sermon sermon,
    required String question,
    required String locale,
  }) async {
    throw error;
  }
}

class _ImmediateAiStudyRepository implements AiStudyRepository {
  int callCount = 0;

  @override
  Future<MemberAiStudyResponse> createBibleStudyHelp({
    required MemberSession session,
    required BibleBook book,
    required int chapter,
    required BibleVerse verse,
    required BibleTranslation translation,
    required String locale,
    required String question,
  }) async {
    callCount += 1;
    return _response;
  }
}

class _PendingAiStudyRepository implements AiStudyRepository {
  final completer = Completer<MemberAiStudyResponse>();

  @override
  Future<MemberAiStudyResponse> createBibleStudyHelp({
    required MemberSession session,
    required BibleBook book,
    required int chapter,
    required BibleVerse verse,
    required BibleTranslation translation,
    required String locale,
    required String question,
  }) {
    return completer.future;
  }
}

class _ImmediateSermonAiRepository implements SermonAiRepository {
  int callCount = 0;

  @override
  Future<MemberAiStudyResponse> askSermonQuestion({
    required MemberSession session,
    required Sermon sermon,
    required String question,
    required String locale,
  }) async {
    callCount += 1;
    return _sermonResponse;
  }
}

class _PendingSermonAiRepository implements SermonAiRepository {
  final completer = Completer<MemberAiStudyResponse>();

  @override
  Future<MemberAiStudyResponse> askSermonQuestion({
    required MemberSession session,
    required Sermon sermon,
    required String question,
    required String locale,
  }) {
    return completer.future;
  }
}

const _response = MemberAiStudyResponse(
  task: 'bible_study_help',
  markdown: '## Generated heading\n\n- First point',
  safetyNotice: 'Localized safety notice.',
);

const _sermonResponse = MemberAiStudyResponse(
  task: 'sermon_qa',
  markdown: '## Generated heading\n\n- First point',
  safetyNotice: 'Localized safety notice.',
);

const _session = MemberSession(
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

const _romans = BibleBook(
  id: 'rom',
  testament: BibleTestament.newTestament,
  category: BibleBookCategory.paulineLetters,
  nameZh: '罗马书',
  nameEn: 'Romans',
  abbreviationZh: '罗',
  abbreviationEn: 'Rom',
  chapterCount: 16,
  sortOrder: 45,
);

const _verse = BibleVerse(
  id: 'rom.8.28',
  number: 28,
  text: 'And we know that all things work together for good.',
);

const _sermon = Sermon(
  id: 'sermon-1',
  title: 'God With Us',
  speaker: 'Pastor Lee',
  date: '2026-06-21',
  series: 'Advent',
  primaryReference: 'Matthew 1:23',
  duration: Duration(minutes: 35),
  summary: 'God comes near to his people.',
  outline: [],
  references: [],
  transcript: SermonTranscript(text: 'Full transcript text.'),
  audioUrl: 'https://example.com/sermon.mp3',
);
