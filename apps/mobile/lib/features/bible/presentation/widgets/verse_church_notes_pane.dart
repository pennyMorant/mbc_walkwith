import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/api/api_error.dart';
import '../../../../core/api/submission_id.dart';
import '../../../../core/diagnostics/app_error_reporter.dart';
import '../../../../core/diagnostics/unexpected_error_reporting.dart';
import '../../../../l10n/app_localizations.dart';
import '../../application/bible_note_actions.dart';
import '../../domain/bible_note.dart';
import '../../domain/bible_verse_note_limits.dart';
import '../../domain/bible_verse.dart';
import 'verse_church_note_editor.dart';
import 'verse_church_notes_tab.dart';

class VerseChurchNotesPane extends ConsumerStatefulWidget {
  const VerseChurchNotesPane({
    super.key,
    required this.verse,
    required this.bookId,
    required this.chapter,
  });

  final BibleVerse verse;
  final String bookId;
  final int chapter;

  @override
  ConsumerState<VerseChurchNotesPane> createState() =>
      _VerseChurchNotesPaneState();
}

class _VerseChurchNotesPaneState extends ConsumerState<VerseChurchNotesPane> {
  final _noteController = TextEditingController();
  final _externalNameController = TextEditingController();
  // The new note's submission: kept while it is retried.
  final _submission = SubmissionId();
  String? _editingNoteId;
  bool _noteSeeded = false;
  // The next note the list gives keeps the text the reader wants to send.
  bool _keepTypedText = false;
  VerseChurchNotePendingAction? _pendingAction;
  String? _errorMessage;

  @override
  void dispose() {
    _noteController.dispose();
    _externalNameController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return ChurchVerseNotesTab(
      verse: widget.verse,
      noteController: _noteController,
      externalNameController: _externalNameController,
      pendingAction: _pendingAction,
      errorMessage: _errorMessage,
      onSeedMine: _seedMine,
      onPublish: _save,
      onDelete: _delete,
    );
  }

  void _seedMine(BibleVerseNote? note) {
    // A send in flight decides itself what a refreshed list means for it.
    if (_noteSeeded || note == null || _pendingAction != null) {
      return;
    }
    _noteSeeded = true;
    _editingNoteId = note.id;
    if (_keepTypedText) {
      _keepTypedText = false;
      return;
    }
    _noteController.text = note.content;
  }

  Future<void> _save() async {
    if (_pendingAction != null) {
      return;
    }
    final content = _noteController.text.trim();
    if (content.isEmpty) {
      setState(() {
        _errorMessage = AppLocalizations.of(context)!.verseNotesEmptyError;
      });
      return;
    }
    setState(() {
      _pendingAction = VerseChurchNotePendingAction.publish;
      _errorMessage = null;
    });
    final errorReporter = ref.read(appErrorReporterProvider);
    try {
      final saved = await ref
          .read(bibleNoteActionsProvider)
          .save(
            submission: _submission,
            verseId: widget.verse.id,
            bookId: widget.bookId,
            chapter: widget.chapter,
            verse: widget.verse.number,
            content: content,
            noteId: _editingNoteId,
            externalDisplayName: _externalNameController.text,
          );
      _editingNoteId = saved.id;
      // The reloaded list must not replace what is typed after the send.
      _noteSeeded = true;
    } on RequestTextTooLong catch (tooLong) {
      if (mounted) {
        setState(() {
          _errorMessage = AppLocalizations.of(context)!
              .textTooLongError(tooLong.max);
        });
      }
    } on VerseNoteOutOfDate catch (outOfDate) {
      // The next send updates the note found, or publishes a new one.
      final published = outOfDate.published;
      _editingNoteId = published?.id;
      _noteSeeded = true;
      _showActionError(
        (l10n) => published == null
            ? l10n.verseNotesNotPublishedError
            : l10n.verseNotesAlreadyPublishedError,
      );
    } catch (error, stack) {
      errorReporter.reportUnlessExpected(
        error,
        stack,
        context: 'saving a church verse note',
      );
      if (error is ApiError &&
          (error.isSubmissionConflict || error.isNotFound)) {
        // The list could not be read again: once it is, it gives the editor
        // the reader's note, if there is one.
        _editingNoteId = null;
        _noteSeeded = false;
        _keepTypedText = true;
      }
      _showActionError((l10n) => l10n.verseNotesActionError);
    } finally {
      if (mounted) {
        setState(() => _pendingAction = null);
      }
    }
  }

  Future<void> _delete(String noteId) async {
    if (_pendingAction != null) {
      return;
    }
    setState(() {
      _pendingAction = VerseChurchNotePendingAction.delete;
      _errorMessage = null;
    });
    final errorReporter = ref.read(appErrorReporterProvider);
    try {
      await ref
          .read(bibleNoteActionsProvider)
          .delete(verseId: widget.verse.id, noteId: noteId);
      _editingNoteId = null;
      _noteController.clear();
      _noteSeeded = true;
    } catch (error, stack) {
      errorReporter.reportUnlessExpected(
        error,
        stack,
        context: 'deleting a church verse note',
      );
      _showActionError((l10n) => l10n.verseNotesActionError);
    } finally {
      if (mounted) {
        setState(() => _pendingAction = null);
      }
    }
  }

  void _showActionError(String Function(AppLocalizations l10n) message) {
    if (!mounted) return;
    setState(() {
      _errorMessage = message(AppLocalizations.of(context)!);
    });
  }
}
