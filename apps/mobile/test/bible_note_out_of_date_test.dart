import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/features/bible/application/bible_note_providers.dart';
import 'package:mbc_walkwith/features/bible/data/bible_notes_repository.dart';
import 'package:mbc_walkwith/features/bible/domain/bible_note.dart';
import 'package:mbc_walkwith/features/bible/domain/bible_verse.dart';
import 'package:mbc_walkwith/features/bible/presentation/widgets/verse_church_notes_pane.dart';
import 'package:mbc_walkwith/l10n/app_localizations_en.dart';

import 'life_test_fakes.dart';
import 'submission_retry_support.dart';

/// The verse note editor when the backend's notes differ from what it holds:
/// without closing it, the reader can always publish the typed text, and
/// never publishes a note twice.
void main() {
  for (final text in ['Third', 'First']) {
    testWidgets('after a conflict, an update and a delete, "$text" is '
        'published as a new note', (tester) async {
      final backend = _NotesBackend()..loseNextAnswer = true;
      await _open(tester, backend);
      await _send(tester, 'First', _l10n.verseNotesPublishAction);
      await _send(tester, 'Second', _l10n.verseNotesPublishAction);
      expect(find.text(_l10n.verseNotesAlreadyPublishedError), findsOneWidget);
      await _send(tester, 'Second', _l10n.verseNotesUpdateAction);
      expect(backend.published, ['Second']);
      await submitSheet(tester, _l10n.verseNotesDeleteAction);
      expect(backend.published, isEmpty);

      await _send(tester, text, _l10n.verseNotesPublishAction);

      expect(backend.published, [text]);
      expect(find.text(_l10n.verseNotesUpdateAction), findsOneWidget);
      _expectNoError();
    });
  }

  testWidgets('a retry of a note deleted elsewhere is not shown as '
      'published; the next send publishes it', (tester) async {
    final backend = _NotesBackend()..loseNextAnswer = true;
    await _open(tester, backend);
    await _send(tester, 'First', _l10n.verseNotesPublishAction);
    backend.setAll(_Status.deleted);

    await _send(tester, 'First', _l10n.verseNotesPublishAction);
    expect(find.text(_l10n.verseNotesNotPublishedError), findsOneWidget);
    expect(_typedText(tester), 'First');

    await submitSheet(tester, _l10n.verseNotesPublishAction);
    expect(backend.published, ['First']);
    _expectNoError();
  });

  testWidgets('a note staff hid before the retry leaves the text to publish '
      'as a new note', (tester) async {
    final backend = _NotesBackend()..loseNextAnswer = true;
    await _open(tester, backend);
    await _send(tester, 'First', _l10n.verseNotesPublishAction);
    backend.setAll(_Status.hidden);

    await _send(tester, 'Second', _l10n.verseNotesPublishAction);
    expect(find.text(_l10n.verseNotesNotPublishedError), findsOneWidget);
    expect(find.text(_l10n.verseNotesAlreadyPublishedError), findsNothing);
    expect(_typedText(tester), 'Second');

    await submitSheet(tester, _l10n.verseNotesPublishAction);
    expect(backend.published, ['Second']);
    _expectNoError();
  });

  testWidgets('an update of a note no longer published leaves the text to '
      'publish as a new note', (tester) async {
    final backend = _NotesBackend();
    await _open(tester, backend);
    await _send(tester, 'First', _l10n.verseNotesPublishAction);
    backend.setAll(_Status.hidden);

    await _send(tester, 'Second', _l10n.verseNotesUpdateAction);
    expect(find.text(_l10n.verseNotesNotPublishedError), findsOneWidget);
    expect(_typedText(tester), 'Second');

    await submitSheet(tester, _l10n.verseNotesPublishAction);
    expect(backend.published, ['Second']);
    _expectNoError();
  });

  testWidgets('a conflict whose notes cannot be read publishes no second '
      'note', (tester) async {
    final backend = _NotesBackend()..loseNextAnswer = true;
    await _open(tester, backend);
    await _send(tester, 'First', _l10n.verseNotesPublishAction);
    backend.listFails = true;
    await _send(tester, 'Second', _l10n.verseNotesPublishAction);
    expect(find.text(_l10n.verseNotesGenericError), findsOneWidget);

    // Read again, the list still lacks the note: the id must not have moved.
    backend
      ..listFails = false
      ..listEmpty = true;
    await submitSheet(tester, _l10n.retryAction);
    expect(_typedText(tester), 'Second');
    backend.listEmpty = false;
    await submitSheet(tester, _l10n.verseNotesPublishAction);
    expect(backend.published, ['First']);
    expect(find.text(_l10n.verseNotesAlreadyPublishedError), findsOneWidget);
    expect(_typedText(tester), 'Second');

    await submitSheet(tester, _l10n.verseNotesUpdateAction);
    expect(backend.published, ['Second']);
    _expectNoError();
  });

  testWidgets('a guest who changed only the name replaces it with the next '
      'send', (tester) async {
    final backend = _NotesBackend()..loseNextAnswer = true;
    await _open(tester, backend);
    await tester.enterText(find.byType(TextField).first, 'Old Name');
    await _send(tester, 'First', _l10n.verseNotesPublishAction);
    await tester.enterText(find.byType(TextField).first, 'New Name');
    await _send(tester, 'First', _l10n.verseNotesPublishAction);
    expect(find.text(_l10n.verseNotesAlreadyPublishedError), findsOneWidget);

    await submitSheet(tester, _l10n.verseNotesUpdateAction);
    expect(backend.notes.single.name, 'New Name');
    _expectNoError();
  });
}

final _l10n = AppLocalizationsEn();

Future<void> _open(WidgetTester tester, _NotesBackend backend) async {
  await tester.pumpWidget(
    lifeTestApp(
      overrides: [
        bibleNotesIdentityProvider.overrideWith(
          (ref) async => const BibleNotesIdentity(externalUserId: 'ext-test'),
        ),
        bibleNotesRepositoryProvider.overrideWithValue(backend),
      ],
      home: const Scaffold(
        body: VerseChurchNotesPane(verse: _verse, bookId: 'rom', chapter: 8),
      ),
    ),
  );
  await tester.pumpAndSettle();
}

Future<void> _send(WidgetTester tester, String text, String action) async {
  await tester.enterText(find.byType(TextField).last, text);
  await submitSheet(tester, action);
}

String? _typedText(WidgetTester tester) =>
    tester.widget<TextField>(find.byType(TextField).last).controller?.text;

void _expectNoError() {
  for (final error in [
    _l10n.verseNotesActionError,
    _l10n.verseNotesAlreadyPublishedError,
    _l10n.verseNotesNotPublishedError,
  ]) {
    expect(find.text(error), findsNothing);
  }
}

const _verse = BibleVerse(
  id: 'rom.8.28',
  number: 28,
  text: 'All things work together for good.',
);

enum _Status { published, hidden, deleted }

class _StoredNote {
  _StoredNote(this.id, this.requestId, this.sent, this.content, this.name);

  final String id;
  final String requestId;
  final (String, String?) sent;
  String content;
  String? name;
  _Status status = _Status.published;
}

/// Answers as the backend does: one note per submission id, whatever became
/// of the note, and only a published note is listed or updated.
class _NotesBackend implements BibleNotesRepository {
  final notes = <_StoredNote>[];
  bool loseNextAnswer = false;
  bool listFails = false;
  bool listEmpty = false;

  Iterable<_StoredNote> get _live =>
      notes.where((note) => note.status == _Status.published);

  List<String> get published => [for (final note in _live) note.content];

  void setAll(_Status status) {
    for (final note in notes) {
      note.status = status;
    }
  }

  @override
  Future<List<BibleVerseNote>> listByVerse(
    String verseId, {
    required BibleNotesIdentity identity,
  }) async {
    if (listFails) throw _refused;
    return [
      if (!listEmpty)
        for (final note in _live) _answer(note, note.content),
    ];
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
    final sent = (content, externalDisplayName);
    for (final note in notes) {
      if (note.requestId != clientRequestId) continue;
      if (note.sent != sent) throw alreadySentConflict;
      if (note.status == _Status.deleted) throw _notFound;
      return _answer(note, content);
    }
    final note = _StoredNote(
      'note-${notes.length + 1}',
      clientRequestId,
      sent,
      content,
      externalDisplayName,
    );
    notes.add(note);
    if (loseNextAnswer) {
      loseNextAnswer = false;
      throw noAnswer;
    }
    return _answer(note, content);
  }

  @override
  Future<BibleVerseNote> update({
    required String noteId,
    required String content,
    required BibleNotesIdentity identity,
    String? externalDisplayName,
  }) async {
    final note = _published(noteId)..content = content;
    if (externalDisplayName?.isNotEmpty == true) {
      note.name = externalDisplayName;
    }
    return _answer(note, content);
  }

  @override
  Future<void> delete(
    String noteId, {
    required BibleNotesIdentity identity,
  }) async {
    _published(noteId).status = _Status.deleted;
  }

  _StoredNote _published(String id) =>
      _live.firstWhere((note) => note.id == id, orElse: () => throw _notFound);

  BibleVerseNote _answer(_StoredNote note, String content) => BibleVerseNote(
    id: note.id,
    verseId: _verse.id,
    bookId: 'rom',
    chapter: 8,
    verse: 28,
    content: content,
    authorType: BibleVerseNoteAuthorType.external,
    authorDisplayName: note.name ?? 'Guest',
    isMine: true,
    createdAt: DateTime.utc(2026, 7, 8),
    updatedAt: DateTime.utc(2026, 7, 8),
  );
}

const _notFound = ApiError(
  message: 'Bible verse note not found.',
  statusCode: 404,
  code: 'bible_verse_note_not_found',
  category: ApiErrorCategory.notFound,
  nextAction: 'refresh',
);

const _refused = ApiError(message: 'Synthetic refusal.', statusCode: 400);
