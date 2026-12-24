import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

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
  String? _editingNoteId;
  bool _noteSeeded = false;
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
    if (_noteSeeded || note == null) {
      return;
    }
    _noteSeeded = true;
    _editingNoteId = note.id;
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
            verseId: widget.verse.id,
            bookId: widget.bookId,
            chapter: widget.chapter,
            verse: widget.verse.number,
            content: content,
            noteId: _editingNoteId,
            externalDisplayName: _externalNameController.text,
          );
      _editingNoteId = saved.id;
    } on RequestTextTooLong catch (tooLong) {
      if (mounted) {
        setState(() {
          _errorMessage = AppLocalizations.of(context)!
              .textTooLongError(tooLong.max);
        });
      }
    } catch (error, stack) {
      errorReporter.reportUnlessExpected(
        error,
        stack,
        context: 'saving a church verse note',
      );
      _showActionError();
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
      _showActionError();
    } finally {
      if (mounted) {
        setState(() => _pendingAction = null);
      }
    }
  }

  void _showActionError() {
    if (!mounted) return;
    setState(() {
      _errorMessage = AppLocalizations.of(context)!.verseNotesActionError;
    });
  }
}
