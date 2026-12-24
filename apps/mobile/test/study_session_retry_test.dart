import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart' show Override;
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/identity/local_account_key.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/core/storage/shared_preferences_provider.dart';
import 'package:mbc_walkwith/features/sermons/application/player/sermon_player_session_provider.dart';
import 'package:mbc_walkwith/features/sermons/application/sermon_offline_audio_providers.dart';
import 'package:mbc_walkwith/features/sermons/data/sermon_progress_models.dart';
import 'package:mbc_walkwith/features/sermons/data/sermon_progress_repository.dart';
import 'package:mbc_walkwith/features/sermons/domain/sermon_offline_audio.dart';
import 'package:mbc_walkwith/features/sermons/presentation/widgets/sermon_player_panel.dart';
import 'package:mbc_walkwith/features/bible/data/bible_notes_repository.dart';
import 'package:mbc_walkwith/features/reading_plans/data/mock_reading_plan_repository.dart';
import 'package:mbc_walkwith/features/reading_plans/data/reading_plan_repository.dart';
import 'package:mbc_walkwith/features/bible/domain/bible_note.dart';
import 'package:mbc_walkwith/features/bible/domain/bible_verse.dart';
import 'package:mbc_walkwith/features/reading_plans/presentation/my_reading_plans_page.dart';
import 'package:mbc_walkwith/features/reading_plans/presentation/widgets/reading_plan_catalog_sheet.dart';
import 'package:mbc_walkwith/features/reading_plans/presentation/widgets/reading_plan_detail_sheet.dart';
import 'package:mbc_walkwith/features/reading_plans/presentation/widgets/reading_plan_history_sheet.dart';
import 'package:mbc_walkwith/features/study/presentation/widgets/study_top_bento.dart';
import 'package:mbc_walkwith/features/bible/presentation/widgets/verse_church_notes_tab.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:mbc_walkwith/theme/app_theme.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'bible_translation_fixtures.dart';
import 'member_session_test_support.dart';
import 'sermon_player_test_support.dart';

/// Study and sermon data that waits on the current member fails with a
/// failed session restore (for example secure storage locked at launch).
/// Each retry must restore the session again, or it awaits the same failure.
void main() {
  late _Restore restore;
  late MockReadingPlanRepository plans;

  setUp(() {
    restore = _Restore();
    plans = MockReadingPlanRepository();
  });

  Future<void> pump(
    WidgetTester tester,
    Widget page, {
    List<Override> overrides = const [],
  }) async {
    SharedPreferences.setMockInitialValues({'external_user_id': 'ext-test'});
    final preferences = await SharedPreferences.getInstance();
    await tester.pumpWidget(
      ProviderScope(
        retry: (_, _) => null,
        overrides: [
          memberSessionOverrideWith(restore.call),
          sharedPreferencesProvider.overrideWithValue(preferences),
          readingPlanRepositoryProvider.overrideWithValue(plans),
          ...overrides,
        ],
        child: MaterialApp(
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          theme: AppTheme.build(null, Brightness.light),
          home: page,
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  Future<void> retry(WidgetTester tester) async {
    expect(restore.calls, 1);
    restore.failing = false;
    await tester.tap(find.text('Retry'));
    await tester.pumpAndSettle();
    expect(restore.calls, 2);
    expect(find.text('Retry'), findsNothing);
  }

  testWidgets('my reading plans, current', (tester) async {
    await pump(tester, const MyReadingPlansPage());
    await retry(tester);
  });

  testWidgets('my reading plans, history', (tester) async {
    await pump(tester, const MyReadingPlansPage());
    await tester.tap(find.text('History'));
    await tester.pumpAndSettle();
    await retry(tester);
  });

  testWidgets('study tab reading plan tile', (tester) async {
    await pump(
      tester,
      Scaffold(
        body: StudyTopBento(
          translation: testWebTranslation,
          // Not the loading skeleton, which keeps animating.
          progressAsync: AsyncValue.error(StateError('none'), StackTrace.empty),
          onOpenReader: (_, _, {restoreScrollOffset = false, verse}) {},
          onOpenSearch: () {},
          onOpenReadingPlans: () {},
        ),
      ),
    );
    await retry(tester);
    expect(find.text('Find plans'), findsOneWidget);
  });

  testWidgets('reading plan detail', (tester) async {
    final plan = (await plans.listPublishedPlans(_guest)).first;
    await pump(
      tester,
      Scaffold(
        body: ReadingPlanDetailSheet(plan: plan, onOpenSession: (_) {}),
      ),
    );
    await retry(tester);
    expect(find.text(plan.title), findsWidgets);
  });

  testWidgets('reading plan catalog', (tester) async {
    await pump(
      tester,
      Scaffold(body: ReadingPlanCatalogSheet(onOpenPlan: (_) {})),
    );
    await retry(tester);
  });

  testWidgets('reading plan history detail', (tester) async {
    final plan = (await plans.listPublishedPlans(_guest)).first;
    final assignment = await plans.selfAssign(plan.id, _guest);
    await pump(
      tester,
      Scaffold(
        body: ReadingPlanHistorySheet(
          assignmentId: assignment.id,
          onRestart: (_) {},
        ),
      ),
    );
    await retry(tester);
  });

  testWidgets('church notes on a verse', (tester) async {
    final note = TextEditingController();
    final name = TextEditingController();
    addTearDown(note.dispose);
    addTearDown(name.dispose);
    await pump(
      tester,
      Scaffold(
        body: ChurchVerseNotesTab(
          verse: const BibleVerse(id: 'JHN.1.1', number: 1, text: 'In'),
          noteController: note,
          externalNameController: name,
          pendingAction: null,
          errorMessage: null,
          onSeedMine: (_) {},
          onPublish: () async {},
          onDelete: (_) async {},
        ),
      ),
      overrides: [
        bibleNotesRepositoryProvider.overrideWithValue(_NoNotesRepository()),
      ],
    );
    await retry(tester);
  });

  testWidgets('sermon player audio', (tester) async {
    final engine = FakeSermonAudioEngine();
    await pump(
      tester,
      const Scaffold(
        body: SermonPlayerPanel(
          sermon: playerTestSermon,
          speed: 1,
          onSpeedPressed: _noop,
        ),
      ),
      overrides: [
        sermonAudioEngineFactoryProvider.overrideWithValue(() => engine),
        sermonProgressRepositoryProvider.overrideWith(
          (ref) => _AccountProgressRepository(
            () => ref.read(localAccountKeyProvider.future),
          ),
        ),
        sermonAudioDownloadProvider.overrideWith(
          (ref, query) =>
              Stream.value(const SermonAudioDownloadState.notDownloaded()),
        ),
      ],
    );
    await retry(tester);
    expect(engine.lastSource, playerTestSermon);
  });
}

void _noop() {}

const _guest = ReadingPlanIdentity(session: null, externalUserId: 'ext-test');

/// Restores no stored session; fails while [failing], as a locked secure
/// storage does.
class _Restore {
  bool failing = true;
  int calls = 0;

  MemberSession? call() {
    calls += 1;
    if (failing) {
      throw const StoredSessionUnreadable('locked');
    }
    return null;
  }
}

class _NoNotesRepository implements BibleNotesRepository {
  @override
  Future<List<BibleVerseNote>> listByVerse(
    String verseId, {
    required BibleNotesIdentity identity,
  }) async => const [];

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

/// Local progress that, like the real one, is read for the current account.
class _AccountProgressRepository implements SermonProgressRepository {
  _AccountProgressRepository(this.accountKey);

  @override
  final Future<String> Function() accountKey;

  @override
  double savedSpeed() => 1;

  @override
  Future<SermonLocalProgress> savedLocalProgress(
    String sermonId, {
    String? forAccount,
  }) async {
    if (forAccount == null) {
      await accountKey();
    }
    return const SermonLocalProgress(position: Duration.zero);
  }

  @override
  Future<SermonRemoteProgress?> fetchRemoteProgress(
    String sermonId, {
    required String forAccount,
  }) async => null;

  @override
  String? recentPlayedSermonId(String accountKey) => null;

  // Saves and reports have nothing to check here.
  @override
  dynamic noSuchMethod(Invocation invocation) => Future<void>.value();
}
