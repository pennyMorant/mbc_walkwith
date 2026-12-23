import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../../core/storage/shared_preferences_provider.dart';
import '../domain/reader_assist_settings.dart';

/// Bible reader preferences: which study aids show, the speech rate, and
/// where each chapter was last scrolled to. They describe this device's
/// reader, not an account, so they stay when the member signs in or out.
class ReaderSettingsRepository {
  ReaderSettingsRepository(this._preferences);

  static const _chapterPeopleKey = 'reader_assist_chapter_people';
  static const _chapterPlacesKey = 'reader_assist_chapter_places';
  static const _lexiconKey = 'reader_assist_lexicon';
  static const _aiStudyHintsKey = 'reader_assist_ai_study_hints';
  static const _hebrewParallelKey = 'reader_assist_hebrew_parallel';
  static const _ttsRateKey = 'reader_tts_rate';
  static const _scrollOffsetKeyPrefix = 'reader_scroll_offset';

  final SharedPreferences _preferences;

  ReaderAssistSettings readAssistSettings() {
    const defaults = ReaderAssistSettings();
    return ReaderAssistSettings(
      showChapterPeople:
          _preferences.getBool(_chapterPeopleKey) ?? defaults.showChapterPeople,
      showChapterPlaces:
          _preferences.getBool(_chapterPlacesKey) ?? defaults.showChapterPlaces,
      showLexicon: _preferences.getBool(_lexiconKey) ?? defaults.showLexicon,
      showAiStudyHints:
          _preferences.getBool(_aiStudyHintsKey) ?? defaults.showAiStudyHints,
      showHebrewParallel:
          _preferences.getBool(_hebrewParallelKey) ??
          defaults.showHebrewParallel,
    );
  }

  Future<void> saveAssistSettings(ReaderAssistSettings settings) async {
    await Future.wait([
      _preferences.setBool(_chapterPeopleKey, settings.showChapterPeople),
      _preferences.setBool(_chapterPlacesKey, settings.showChapterPlaces),
      _preferences.setBool(_lexiconKey, settings.showLexicon),
      _preferences.setBool(_aiStudyHintsKey, settings.showAiStudyHints),
      _preferences.setBool(_hebrewParallelKey, settings.showHebrewParallel),
    ]);
  }

  double? readTtsRate() => _preferences.getDouble(_ttsRateKey);

  Future<void> saveTtsRate(double rate) async {
    await _preferences.setDouble(_ttsRateKey, rate);
  }

  /// [passageKey] names one translation's chapter, such as `kjv:JHN:3`.
  double? readScrollOffset(String passageKey) {
    return _preferences.getDouble('$_scrollOffsetKeyPrefix:$passageKey');
  }

  Future<void> saveScrollOffset(String passageKey, double offset) async {
    await _preferences.setDouble('$_scrollOffsetKeyPrefix:$passageKey', offset);
  }
}

final readerSettingsRepositoryProvider = Provider<ReaderSettingsRepository>(
  (ref) => ReaderSettingsRepository(ref.watch(sharedPreferencesProvider)),
);
