import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/submission_id.dart';
import 'package:mbc_walkwith/features/bible/application/bible_note_actions.dart';
import 'package:mbc_walkwith/features/bible/application/bible_note_providers.dart';
import 'package:mbc_walkwith/features/bible/data/bible_notes_repository.dart';
import 'package:mbc_walkwith/features/bible/domain/bible_note.dart';
import 'package:mbc_walkwith/features/bible/domain/bible_verse.dart';
import 'package:mbc_walkwith/features/bible/domain/bible_verse_note_limits.dart';
import 'package:mbc_walkwith/features/bible/presentation/widgets/verse_church_notes_pane.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:mbc_walkwith/theme/app_theme.dart';

// zod counts UTF-16 code units: each 🙏 is two, so these texts fit the
// fields' character counters and the backend would still refuse them.
void main() {
  test('a church note or its name too long to send sends nothing', () async {
    final repository = _RecordingBibleNotesRepository();
    final container = ProviderContainer.test(
      overrides: [
        _identityOverride,
        bibleNotesRepositoryProvider.overrideWithValue(repository),
      ],
    );
    final actions = container.read(bibleNoteActionsProvider);
    Future<BibleVerseNote> save(
      String content, {
      String? noteId,
      String? name,
    }) {
      return actions.save(
        submission: SubmissionId(),
        verseId: _verse.id,
        bookId: 'rom',
        chapter: 8,
        verse: 28,
        content: content,
        noteId: noteId,
        externalDisplayName: name,
      );
    }

    Matcher tooLong(int max) => throwsA(
      isA<RequestTextTooLong>().having((error) => error.max, 'max', max),
    );

    await expectLater(save('🙏' * 1001), tooLong(2000));
    await expectLater(save('🙏' * 1001, noteId: 'note-1'), tooLong(2000));
    await expectLater(save('A reflection', name: '🙏' * 41), tooLong(80));
    await expectLater(
      save('A reflection', noteId: 'note-1', name: '🙏' * 41),
      tooLong(80),
    );
    expect(repository.sent, isEmpty);

    await save('🙏' * 1000, name: '🙏' * 40);
    await save('🙏' * 1000, noteId: 'note-1', name: '🙏' * 40);
    expect(repository.sent, ['create', 'update']);
  });

  testWidgets('the church notes pane says a note is too long to send', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(400, 1200);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final repository = _RecordingBibleNotesRepository();
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          _identityOverride,
          bibleNotesRepositoryProvider.overrideWithValue(repository),
        ],
        child: MaterialApp(
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          theme: AppTheme.build(null, Brightness.light),
          home: const Scaffold(
            body: VerseChurchNotesPane(
              verse: _verse,
              bookId: 'rom',
              chapter: 8,
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    final l10n = lookupAppLocalizations(const Locale('en'));

    final fields = find.byType(TextField);
    await tester.enterText(fields.at(1), '🙏' * 1001);
    final publish = find.text(l10n.verseNotesPublishAction);
    await tester.ensureVisible(publish);
    await tester.tap(publish);
    await tester.pumpAndSettle();

    expect(repository.sent, isEmpty);
    expect(find.text(l10n.textTooLongError(2000)), findsOneWidget);
  });
}

const _verse = BibleVerse(
  id: 'rom.8.28',
  number: 28,
  text: 'All things work together for good.',
);

final _identityOverride = bibleNotesIdentityProvider.overrideWith(
  (ref) async => const BibleNotesIdentity(externalUserId: 'ext-test'),
);

class _RecordingBibleNotesRepository implements BibleNotesRepository {
  final sent = <String>[];

  @override
  Future<List<BibleVerseNote>> listByVerse(
    String verseId, {
    required BibleNotesIdentity identity,
  }) async => const [];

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
    sent.add('create');
    return _note('created', content);
  }

  @override
  Future<BibleVerseNote> update({
    required String noteId,
    required String content,
    required BibleNotesIdentity identity,
    String? externalDisplayName,
  }) async {
    sent.add('update');
    return _note(noteId, content);
  }

  @override
  Future<void> delete(
    String noteId, {
    required BibleNotesIdentity identity,
  }) async {}
}

BibleVerseNote _note(String id, String content) {
  return BibleVerseNote(
    id: id,
    verseId: _verse.id,
    bookId: 'rom',
    chapter: 8,
    verse: 28,
    content: content,
    authorType: BibleVerseNoteAuthorType.external,
    authorDisplayName: 'Guest',
    isMine: true,
    createdAt: DateTime.utc(2026, 11, 2),
    updatedAt: DateTime.utc(2026, 11, 2),
  );
}
