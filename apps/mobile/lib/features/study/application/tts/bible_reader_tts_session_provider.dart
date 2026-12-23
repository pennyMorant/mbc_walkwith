import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/identity/local_account_key.dart';
import '../../../../core/media/app_media_session_provider.dart';
import '../../data/bible_tts_controller.dart';
import '../../data/reader_settings_repository.dart';
import '../../domain/bible_tts_rate.dart';
import '../study_annotation_actions.dart';
import 'bible_reader_tts_session.dart';

/// Creates the platform TTS engine; tests replace it with a fake engine.
final bibleTtsEngineFactoryProvider = Provider<TtsPlaybackEngineFactory>(
  (ref) => FlutterTtsPlaybackEngine.new,
);

final bibleReaderTtsSessionProvider = Provider<BibleReaderTtsSession>((ref) {
  final readerSettings = ref.read(readerSettingsRepositoryProvider);
  final annotationActions = ref.read(studyAnnotationActionsProvider);

  // A verse counts for the account using the App when it starts, once that
  // account is known: not while a sign-in or sign-out still loads the next
  // account, and not while the session restore fails, which its owner
  // reports.
  Future<void> recordVerseProgress({
    required String bookId,
    required int chapter,
    required BibleTtsVerse verse,
  }) async {
    final accountKey = settledAccountKey(ref.read(localAccountKeyProvider));
    if (accountKey == null) {
      return;
    }
    try {
      await annotationActions.saveReadingProgress(
        bookId: bookId,
        chapter: chapter,
        verseId: verse.id,
        forAccount: accountKey,
      );
    } catch (_) {
      // The action already reported it. Progress is auxiliary, so reading
      // aloud goes on.
    }
  }

  final session = BibleReaderTtsSession(
    initialRate: bibleTtsDefaultRate,
    mediaSession: ref.read(appMediaSessionProvider),
    engineFactory: ref.read(bibleTtsEngineFactoryProvider),
    saveRate: readerSettings.saveTtsRate,
    recordVerseProgress: recordVerseProgress,
  );
  // Reading aloud belongs to the account that started it, as sermon playback
  // does: when another account settles, it stops, so the old session records
  // no more verses for the new account.
  ref.listen<AsyncValue<String>>(localAccountKeyProvider, (previous, next) {
    final before = previous?.value;
    final after = next.value;
    if (before != null && after != null && before != after) {
      unawaited(session.stop());
    }
  });

  unawaited(session.restoreSavedRate(readerSettings.readTtsRate()));
  ref.onDispose(session.dispose);
  return session;
});
