import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/media/app_media_session_provider.dart';
import '../../data/reader_settings_repository.dart';
import '../../domain/bible_tts_rate.dart';
import '../study_annotation_actions.dart';
import 'bible_reader_tts_session.dart';

final bibleReaderTtsSessionProvider = Provider<BibleReaderTtsSession>((ref) {
  final readerSettings = ref.read(readerSettingsRepositoryProvider);
  final session = BibleReaderTtsSession(
    initialRate: bibleTtsDefaultRate,
    mediaSession: ref.read(appMediaSessionProvider),
    saveRate: readerSettings.saveTtsRate,
    recordVerseProgress: ({required bookId, required chapter, required verse}) {
      return ref
          .read(studyAnnotationActionsProvider)
          .saveReadingProgress(
            bookId: bookId,
            chapter: chapter,
            verseId: verse.id,
          );
    },
  );

  unawaited(session.restoreSavedRate(readerSettings.readTtsRate()));
  ref.onDispose(session.dispose);
  return session;
});
