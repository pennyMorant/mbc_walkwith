import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../data/bible_notes_repository.dart';
import '../domain/bible_note.dart';
import 'bible_note_providers.dart';

final bibleNoteActionsProvider = Provider<BibleNoteActions>(
  (ref) => BibleNoteActions(ref),
);

/// Shared church notes on a verse.
class BibleNoteActions {
  const BibleNoteActions(this._ref);

  final Ref _ref;

  BibleNotesRepository get _repository =>
      _ref.read(bibleNotesRepositoryProvider);

  Future<BibleNotesIdentity> _identity() =>
      _ref.read(bibleNotesIdentityProvider.future);

  /// Creates a note, or updates [noteId] when given, and returns the saved
  /// note.
  Future<BibleVerseNote> save({
    required String verseId,
    required String bookId,
    required int chapter,
    required int verse,
    required String content,
    String? noteId,
    String? externalDisplayName,
  }) async {
    final identity = await _identity();
    final saved = noteId == null
        ? await _repository.create(
            verseId: verseId,
            bookId: bookId,
            chapter: chapter,
            verse: verse,
            content: content,
            identity: identity,
            externalDisplayName: externalDisplayName,
          )
        : await _repository.update(
            noteId: noteId,
            content: content,
            identity: identity,
          );
    _ref.invalidate(bibleVerseNotesProvider(verseId));
    return saved;
  }

  Future<void> delete({required String verseId, required String noteId}) async {
    await _repository.delete(noteId, identity: await _identity());
    _ref.invalidate(bibleVerseNotesProvider(verseId));
  }
}
