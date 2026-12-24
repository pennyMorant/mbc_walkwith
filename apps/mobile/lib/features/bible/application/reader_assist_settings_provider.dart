import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../data/reader_settings_repository.dart';
import '../domain/reader_assist_settings.dart';

final readerAssistSettingsProvider =
    NotifierProvider<ReaderAssistSettingsNotifier, ReaderAssistSettings>(
      ReaderAssistSettingsNotifier.new,
    );

class ReaderAssistSettingsNotifier extends Notifier<ReaderAssistSettings> {
  @override
  ReaderAssistSettings build() {
    return ref.watch(readerSettingsRepositoryProvider).readAssistSettings();
  }

  void updateChapterPeople(bool enabled) {
    _update(state.copyWith(showChapterPeople: enabled));
  }

  void updateChapterPlaces(bool enabled) {
    _update(state.copyWith(showChapterPlaces: enabled));
  }

  void updateLexicon(bool enabled) {
    _update(state.copyWith(showLexicon: enabled));
  }

  void updateAiStudyHints(bool enabled) {
    _update(state.copyWith(showAiStudyHints: enabled));
  }

  void updateHebrewParallel(bool enabled) {
    _update(state.copyWith(showHebrewParallel: enabled));
  }

  void _update(ReaderAssistSettings next) {
    state = next;
    unawaited(
      ref.read(readerSettingsRepositoryProvider).saveAssistSettings(next),
    );
  }
}
