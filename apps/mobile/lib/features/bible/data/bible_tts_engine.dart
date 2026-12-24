import 'dart:async';
import 'dart:io';

import 'package:audio_session/audio_session.dart';
import 'package:flutter_tts/flutter_tts.dart';

abstract class TtsPlaybackEngine {
  Future<void> prepareForBackgroundPlayback();

  Future<void> awaitSpeakCompletion(bool enabled);

  Future<Object?> setLanguage(String languageCode);

  Future<void> setSpeechRate(double rate);

  Future<void> setVolume(double volume);

  Future<void> setPitch(double pitch);

  /// Speaks [text] and completes when it is done: 1 or true when the whole
  /// text was spoken, another value when speech stopped early. Throws
  /// [TtsSpeakFailed] when the system engine fails it.
  Future<Object?> speak(String text);

  Future<void> pause();

  Future<void> stop();
}

/// The system engine failed to speak an utterance.
class TtsSpeakFailed implements Exception {
  const TtsSpeakFailed(this.message);

  final String message;

  @override
  String toString() => 'TtsSpeakFailed($message)';
}

class FlutterTtsPlaybackEngine implements TtsPlaybackEngine {
  FlutterTtsPlaybackEngine([FlutterTts? tts]) : _tts = tts ?? FlutterTts() {
    // Android reports a failed utterance only through the error handler and
    // never completes the awaited speak (flutter_tts 4.2.5), which would
    // leave reading aloud "speaking" for good.
    _tts.setErrorHandler(_failPendingSpeak);
  }

  final FlutterTts _tts;
  Completer<Object?>? _pendingSpeak;

  @override
  Future<void> prepareForBackgroundPlayback() async {
    final audioSession = await AudioSession.instance;
    await audioSession.configure(const AudioSessionConfiguration.speech());

    if (!Platform.isIOS) {
      return;
    }
    await _tts.setIosAudioCategory(
      IosTextToSpeechAudioCategory.playback,
      const [
        IosTextToSpeechAudioCategoryOptions.allowBluetooth,
        IosTextToSpeechAudioCategoryOptions.allowBluetoothA2DP,
        IosTextToSpeechAudioCategoryOptions.allowAirPlay,
      ],
      IosTextToSpeechAudioMode.spokenAudio,
    );
  }

  @override
  Future<void> awaitSpeakCompletion(bool enabled) {
    return _tts.awaitSpeakCompletion(enabled);
  }

  @override
  Future<Object?> setLanguage(String languageCode) {
    return _tts.setLanguage(languageCode);
  }

  @override
  Future<void> setSpeechRate(double rate) {
    return _tts.setSpeechRate(rate);
  }

  @override
  Future<void> setVolume(double volume) {
    return _tts.setVolume(volume);
  }

  @override
  Future<void> setPitch(double pitch) {
    return _tts.setPitch(pitch);
  }

  @override
  Future<Object?> speak(String text) {
    final pending = Completer<Object?>();
    _pendingSpeak = pending;
    unawaited(
      _speakOnPlatform(text).then(
        (result) {
          if (!pending.isCompleted) pending.complete(result);
        },
        onError: (Object error, StackTrace stack) {
          if (!pending.isCompleted) pending.completeError(error, stack);
        },
      ),
    );
    return pending.future.whenComplete(() {
      if (identical(_pendingSpeak, pending)) _pendingSpeak = null;
    });
  }

  void _failPendingSpeak(dynamic message) {
    final pending = _pendingSpeak;
    _pendingSpeak = null;
    if (pending != null && !pending.isCompleted) {
      pending.completeError(TtsSpeakFailed('$message'));
    }
  }

  Future<Object?> _speakOnPlatform(String text) async {
    if (!Platform.isIOS) {
      return _tts.speak(text, focus: Platform.isAndroid);
    }

    await _tts.setSharedInstance(true);
    try {
      return await _tts.speak(text);
    } finally {
      await _tts.setSharedInstance(false);
    }
  }

  @override
  Future<void> pause() {
    return _tts.pause();
  }

  @override
  Future<void> stop() {
    return _tts.stop();
  }
}

typedef TtsPlaybackEngineFactory = TtsPlaybackEngine Function();
