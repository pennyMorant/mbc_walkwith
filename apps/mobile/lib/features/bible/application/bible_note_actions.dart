import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/api/api_error.dart';
import '../../../core/api/submission_id.dart';
import '../data/bible_notes_repository.dart';
import '../domain/bible_note.dart';
import '../domain/bible_verse_note_limits.dart';
import 'bible_note_providers.dart';

final bibleNoteActionsProvider = Provider<BibleNoteActions>(
  (ref) => BibleNoteActions(ref),
);

/// A note that was not saved because the backend's notes differ from what the
/// editor held, with the author's note as the verse's list, read again, now
/// has it: [published] is null when they have none.
class VerseNoteOutOfDate implements Exception {
  const VerseNoteOutOfDate(this.published);

  final BibleVerseNote? published;
}

/// Shared church notes on a verse.
class BibleNoteActions {
  const BibleNoteActions(this._ref);

  final Ref _ref;

  BibleNotesRepository get _repository =>
      _ref.read(bibleNotesRepositoryProvider);

  Future<BibleNotesIdentity> _identity() =>
      _ref.read(bibleNotesIdentityProvider.future);

  /// Creates a note, or updates [noteId] when given, and returns the saved
  /// note. Throws [RequestTextTooLong] for a note or display name longer than
  /// the backend accepts, sending nothing.
  ///
  /// [submission] is the editor's, for a new note: a retry of a failed or
  /// unanswered send sends its id again, so the backend publishes the note
  /// once, and a published note moves it on.
  ///
  /// When the id was already sent with another text
  /// ([ApiError.isSubmissionConflict]), or the note is no longer there, the
  /// verse's notes are read again and [VerseNoteOutOfDate] says what they
  /// hold: the note to update, or none, and then the next send publishes a
  /// new one. Only that answer moves the id on. While the notes cannot be
  /// read the error itself is thrown and the id stays, so a note that is
  /// still published is never published twice.
  Future<BibleVerseNote> save({
    required SubmissionId submission,
    required String verseId,
    required String bookId,
    required int chapter,
    required int verse,
    required String content,
    String? noteId,
    String? externalDisplayName,
  }) async {
    bibleVerseNoteContentLimit.check(content);
    bibleVerseNoteDisplayNameLimit.check(externalDisplayName);
    final identity = await _identity();
    final BibleVerseNote saved;
    try {
      saved = noteId == null
          ? await _repository.create(
              clientRequestId: submission.value,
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
              externalDisplayName: externalDisplayName,
            );
    } on ApiError catch (error) {
      if (!error.isSubmissionConflict && !error.isNotFound) rethrow;
      final List<BibleVerseNote> notes;
      try {
        notes = await _ref.refresh(bibleVerseNotesProvider(verseId).future);
      } catch (_) {
        throw error;
      }
      submission.next();
      throw VerseNoteOutOfDate(notes.where((note) => note.isMine).firstOrNull);
    }
    if (noteId == null) submission.next();
    _ref.invalidate(bibleVerseNotesProvider(verseId));
    return saved;
  }

  Future<void> delete({required String verseId, required String noteId}) async {
    await _repository.delete(noteId, identity: await _identity());
    _ref.invalidate(bibleVerseNotesProvider(verseId));
  }
}
