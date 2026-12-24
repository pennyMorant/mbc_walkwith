import '../domain/bible_tts_state.dart';
import 'bible_tts_engine.dart';
import 'bible_tts_engine_setup.dart';

export 'bible_tts_engine.dart';

class BibleTtsController {
  BibleTtsController({
    required double initialRate,
    required BibleTtsStateListener onStateChanged,
    TtsPlaybackEngineFactory? engineFactory,
  }) : _onStateChanged = onStateChanged,
       _engineFactory = engineFactory ?? FlutterTtsPlaybackEngine.new,
       _state = BibleTtsState.initial(rate: initialRate);

  final BibleTtsStateListener _onStateChanged;
  final TtsPlaybackEngineFactory _engineFactory;
  TtsPlaybackEngine? _engine;
  BibleTtsState _state;
  int _runId = 0;
  bool _disposed = false;

  BibleTtsState get state => _state;

  Future<void> setRate(double rate) async {
    final engine = _engine;
    if (engine == null) {
      _emit(_state.copyWith(rate: rate));
      return;
    }
    try {
      await engine.setSpeechRate(rate);
      _emit(_state.copyWith(rate: rate, clearError: true));
    } catch (error) {
      _emit(
        _state.copyWith(
          status: BibleTtsStatus.error,
          errorCode: BibleTtsErrorCode.ttsEngineUnavailable,
        ),
      );
      throw BibleTtsException(
        BibleTtsErrorCode.ttsEngineUnavailable,
        cause: error,
      );
    }
  }

  Future<void> speak({
    required List<BibleTtsVerse> verses,
    required String textLocale,
    required int startIndex,
    BibleTtsVerseStarted? onVerseStarted,
  }) async {
    if (_disposed) {
      final error = const BibleTtsException(BibleTtsErrorCode.ttsDisposed);
      _state = _state.copyWith(
        status: BibleTtsStatus.error,
        errorCode: error.code,
      );
      throw error;
    }

    final textError = BibleTtsEngineSetup.validateVerses(verses);
    if (textError != null) {
      _emit(
        _state.copyWith(
          status: BibleTtsStatus.error,
          errorCode: textError.code,
        ),
      );
      throw textError;
    }

    final safeStartIndex = startIndex.clamp(0, verses.length - 1).toInt();
    final runId = ++_runId;
    try {
      _emit(
        _state.copyWith(
          status: BibleTtsStatus.loading,
          currentVerseIndex: safeStartIndex,
          clearCurrentVerse: true,
          clearError: true,
        ),
      );

      final engine = await _ensureEngine(textLocale);
      if (runId != _runId) {
        return;
      }
      await engine.stop();
      if (runId != _runId) {
        return;
      }

      _emit(
        _state.copyWith(
          status: BibleTtsStatus.speaking,
          currentVerseIndex: safeStartIndex,
          clearError: true,
        ),
      );

      for (var index = safeStartIndex; index < verses.length; index++) {
        if (runId != _runId) {
          return;
        }

        final verse = verses[index];
        if (!verse.hasText) {
          continue;
        }
        _emit(
          _state.copyWith(
            status: BibleTtsStatus.speaking,
            currentVerseId: verse.id,
            currentVerseIndex: index,
            clearError: true,
          ),
        );
        onVerseStarted?.call(verse, index);

        Object? result;
        try {
          result = await engine.speak(
            BibleTtsEngineSetup.spokenTextForVerse(verse),
          );
        } on TtsSpeakFailed {
          // The system engine failed this verse; the member continues from
          // it, as after an interruption.
          result = null;
        }
        if (runId != _runId) {
          return;
        }
        if (result != 1 && result != true) {
          _emit(
            _state.copyWith(
              status: BibleTtsStatus.interrupted,
              errorCode: BibleTtsErrorCode.ttsInterrupted,
            ),
          );
          return;
        }
      }

      if (runId != _runId) {
        return;
      }
      _emit(
        _state.copyWith(
          status: BibleTtsStatus.stopped,
          clearCurrentVerse: true,
          clearError: true,
        ),
      );
    } on BibleTtsException catch (error) {
      if (runId == _runId) {
        _emit(
          _state.copyWith(status: BibleTtsStatus.error, errorCode: error.code),
        );
      }
      rethrow;
    } catch (error) {
      if (runId == _runId) {
        _emit(
          _state.copyWith(
            status: BibleTtsStatus.error,
            errorCode: BibleTtsErrorCode.ttsStartFailed,
          ),
        );
      }
      throw BibleTtsException(BibleTtsErrorCode.ttsStartFailed, cause: error);
    }
  }

  Future<void> pause() async {
    if (_state.status != BibleTtsStatus.speaking) {
      return;
    }
    final runId = ++_runId;
    try {
      await _engine?.pause();
      if (runId != _runId) {
        return;
      }
      _emit(_state.copyWith(status: BibleTtsStatus.paused, clearError: true));
    } catch (error) {
      if (runId == _runId) {
        _emit(
          _state.copyWith(
            status: BibleTtsStatus.interrupted,
            errorCode: BibleTtsErrorCode.ttsInterrupted,
          ),
        );
      }
      throw BibleTtsException(BibleTtsErrorCode.ttsInterrupted, cause: error);
    }
  }

  Future<void> stop() async {
    final runId = ++_runId;
    final engine = _engine;
    _engine = null;
    try {
      await engine?.stop();
      if (runId != _runId) {
        return;
      }
      _emit(
        _state.copyWith(
          status: BibleTtsStatus.stopped,
          clearCurrentVerse: true,
          clearError: true,
        ),
      );
    } catch (error) {
      if (runId == _runId) {
        _emit(
          _state.copyWith(
            status: BibleTtsStatus.error,
            errorCode: BibleTtsErrorCode.ttsEngineUnavailable,
          ),
        );
      }
      throw BibleTtsException(
        BibleTtsErrorCode.ttsEngineUnavailable,
        cause: error,
      );
    }
  }

  Future<void> dispose() async {
    _runId++;
    _disposed = true;
    final engine = _engine;
    _engine = null;
    if (engine != null) {
      try {
        await engine.stop();
      } catch (_) {
        // Disposal is best-effort after the controller stops publishing state.
      }
    }
    _state = _state.copyWith(
      status: BibleTtsStatus.stopped,
      clearCurrentVerse: true,
      clearError: true,
    );
  }

  Future<TtsPlaybackEngine> _ensureEngine(String textLocale) async {
    final existing = _engine;
    if (existing != null) {
      await BibleTtsEngineSetup.configure(
        engine: existing,
        textLocale: textLocale,
        rate: _state.rate,
      );
      return existing;
    }

    late final TtsPlaybackEngine engine;
    try {
      engine = _engineFactory();
    } catch (error) {
      throw BibleTtsException(
        BibleTtsErrorCode.ttsEngineUnavailable,
        cause: error,
      );
    }

    _engine = engine;
    try {
      await engine.prepareForBackgroundPlayback();
      await engine.awaitSpeakCompletion(true);
      await BibleTtsEngineSetup.configure(
        engine: engine,
        textLocale: textLocale,
        rate: _state.rate,
      );
      return engine;
    } catch (_) {
      _engine = null;
      rethrow;
    }
  }

  void _emit(BibleTtsState state) {
    _state = state;
    if (_disposed) {
      return;
    }
    _onStateChanged(state);
  }
}
