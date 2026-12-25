import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/submission_id.dart';
import 'package:mbc_walkwith/features/bible/application/bible_note_actions.dart';
import 'package:mbc_walkwith/features/bible/application/bible_note_providers.dart';
import 'package:mbc_walkwith/features/bible/data/bible_notes_repository.dart';
import 'package:mbc_walkwith/features/bible/domain/bible_note.dart';
import 'package:mbc_walkwith/features/bible/domain/bible_verse.dart';
import 'package:mbc_walkwith/features/bible/presentation/widgets/verse_church_notes_pane.dart';
import 'package:mbc_walkwith/l10n/app_localizations_en.dart';

import 'life_test_fakes.dart';
import 'submission_retry_support.dart';

/// A verse note editor sends one submission id while it retries, so the
/// backend publishes the note once.
void main() {
  test('a retry after no answer resends the id; a published note moves it '
      'on', () async {
    final repository = _RecordingNotesRepository()..failures.add(noAnswer);
    final container = ProviderContainer.test(
      overrides: [
        _guestIdentity,
        bibleNotesRepositoryProvider.overrideWithValue(repository),
      ],
    );
    final submission = SubmissionId();
    Future<void> save() => container
        .read(bibleNoteActionsProvider)
        .save(
          submission: submission,
          verseId: _verse.id,
          bookId: 'rom',
          chapter: 8,
          verse: 28,
          content: 'A reflection',
        );

    await expectLater(save(), throwsA(same(noAnswer)));
    await save();

    expect(repository.sentIds, hasLength(2));
    expect(repository.sentIds[1], repository.sentIds[0]);
    expect(submission.value, isNot(repository.sentIds[1]));
  });

  testWidgets('a retry with another text finds the note already published, '
      'keeps the text, and the next send replaces the note', (tester) async {
    final repository = _RecordingNotesRepository()
      ..failures.addAll([noAnswer, alreadySentConflict]);
    await tester.pumpWidget(
      lifeTestApp(
        overrides: [
          _guestIdentity,
          bibleNotesRepositoryProvider.overrideWithValue(repository),
        ],
        home: const Scaffold(
          body: VerseChurchNotesPane(verse: _verse, bookId: 'rom', chapter: 8),
        ),
      ),
    );
    await tester.pumpAndSettle();
    final l10n = AppLocalizationsEn();
    final field = find.byType(TextField).last;

    await tester.enterText(field, 'First text');
    await submitSheet(tester, l10n.verseNotesPublishAction);
    expect(find.text(l10n.verseNotesActionError), findsOneWidget);

    // The unanswered send did publish the first text.
    repository.notes.add(_note('First text'));
    await tester.enterText(find.byType(TextField).last, 'Second text');
    await submitSheet(tester, l10n.verseNotesPublishAction);

    expect(find.text(l10n.verseNotesAlreadyPublishedError), findsOneWidget);
    expect(repository.sentIds, hasLength(2));
    expect(repository.sentIds[1], repository.sentIds[0]);
    expect(
      tester.widget<TextField>(find.byType(TextField).last).controller?.text,
      'Second text',
    );

    await submitSheet(tester, l10n.verseNotesUpdateAction);
    expect(repository.sentIds, hasLength(2));
    expect(repository.updates, {'note-1': 'Second text'});
    expect(find.text(l10n.verseNotesAlreadyPublishedError), findsNothing);
  });

  testWidgets('text typed after a first publish survives the reloaded list', (
    tester,
  ) async {
    final repository = _RecordingNotesRepository();
    await tester.pumpWidget(
      lifeTestApp(
        overrides: [
          _guestIdentity,
          bibleNotesRepositoryProvider.overrideWithValue(repository),
        ],
        home: const Scaffold(
          body: VerseChurchNotesPane(verse: _verse, bookId: 'rom', chapter: 8),
        ),
      ),
    );
    await tester.pumpAndSettle();

    await tester.enterText(find.byType(TextField).last, 'First');
    repository.notes.add(_note('First'));
    final reload = repository.listGate = Completer<void>();
    await tester.tap(find.text(AppLocalizationsEn().verseNotesPublishAction));
    await tester.pump();
    await tester.pump();
    await tester.enterText(find.byType(TextField).last, 'First and more');
    reload.complete();
    await tester.pumpAndSettle();

    expect(
      tester.widget<TextField>(find.byType(TextField).last).controller?.text,
      'First and more',
    );
  });
}

final _guestIdentity = bibleNotesIdentityProvider.overrideWith(
  (ref) async => const BibleNotesIdentity(externalUserId: 'ext-test'),
);

const _verse = BibleVerse(
  id: 'rom.8.28',
  number: 28,
  text: 'All things work together for good.',
);

BibleVerseNote _note(String content) => BibleVerseNote(
  id: 'note-1',
  verseId: _verse.id,
  bookId: 'rom',
  chapter: 8,
  verse: 28,
  content: content,
  authorType: BibleVerseNoteAuthorType.external,
  authorDisplayName: 'Guest',
  isMine: true,
  createdAt: DateTime.utc(2026, 7, 8),
  updatedAt: DateTime.utc(2026, 7, 8),
);

/// Records each new note's submission id and each update; fails a create for
/// each of [failures], in order.
class _RecordingNotesRepository implements BibleNotesRepository {
  final sentIds = <String>[];
  final failures = <Object>[];
  final updates = <String, String>{};
  final notes = <BibleVerseNote>[];

  /// Holds the list back until it completes.
  Completer<void>? listGate;

  @override
  Future<List<BibleVerseNote>> listByVerse(
    String verseId, {
    required BibleNotesIdentity identity,
  }) async {
    await listGate?.future;
    return List.of(notes);
  }

  @override
  Future<BibleVerseNote> create({
    required String clientRequestId,
    required String verseId,
    required String bookId,
    required int chapter,
    required int verse,
    required String content,
    required BibleNotesIdentity identity,
    String? externalDisplayName,
  }) async {
    sentIds.add(clientRequestId);
    if (failures.isNotEmpty) {
      throw failures.removeAt(0);
    }
    return _note(content);
  }

  @override
  Future<BibleVerseNote> update({
    required String noteId,
    required String content,
    required BibleNotesIdentity identity,
    String? externalDisplayName,
  }) async {
    updates[noteId] = content;
    return _note(content);
  }

  @override
  Future<void> delete(
    String noteId, {
    required BibleNotesIdentity identity,
  }) async {}
}
