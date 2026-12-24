import '../domain/bible_tts_state.dart';
import 'bible_tts_engine.dart';

abstract final class BibleTtsEngineSetup {
  static Future<void> configure({
    required TtsPlaybackEngine engine,
    required String textLocale,
    required double rate,
  }) async {
    try {
      final result = await engine.setLanguage(speechLanguageFor(textLocale));
      if (result != 1 && result != true) {
        throw StateError('TTS language unavailable');
      }
    } catch (error) {
      throw BibleTtsException(
        BibleTtsErrorCode.ttsLanguageUnavailable,
        cause: error,
      );
    }

    try {
      await engine.setSpeechRate(rate);
      await engine.setVolume(1);
      await engine.setPitch(1);
    } catch (error) {
      throw BibleTtsException(
        BibleTtsErrorCode.ttsEngineUnavailable,
        cause: error,
      );
    }
  }

  /// The system voice for text in [textLocale], the BCP 47 language of the
  /// Bible pack being read (`zh-Hans`, `en`, ...). System engines want a
  /// language with a region, so Chinese scripts map to their usual region and
  /// a bare language gets a default one.
  static String speechLanguageFor(String textLocale) {
    final parts = textLocale.split(RegExp('[-_]'));
    final language = parts.first.toLowerCase();
    if (language == 'zh') {
      final subtags = parts.skip(1).map((part) => part.toLowerCase()).toSet();
      final traditional =
          subtags.contains('hant') ||
          subtags.contains('tw') ||
          subtags.contains('hk') ||
          subtags.contains('mo');
      return traditional ? 'zh-TW' : 'zh-CN';
    }
    final region = parts
        .skip(1)
        .where((part) => part.length == 2)
        .map((part) => part.toUpperCase())
        .firstOrNull;
    if (region != null) {
      return '$language-$region';
    }
    return switch (language) {
      'en' => 'en-US',
      'es' => 'es-ES',
      'hbo' || 'he' => 'he-IL',
      _ => language,
    };
  }

  static String spokenTextForVerse(BibleTtsVerse verse) {
    return '${verse.number}. ${verse.text}';
  }

  static BibleTtsException? validateVerses(List<BibleTtsVerse> verses) {
    if (verses.isEmpty) {
      return const BibleTtsException(BibleTtsErrorCode.bibleTextMissing);
    }
    for (final verse in verses) {
      if (verse.text.trim().isEmpty) {
        return const BibleTtsException(BibleTtsErrorCode.bibleTextMissing);
      }
    }
    return null;
  }
}
