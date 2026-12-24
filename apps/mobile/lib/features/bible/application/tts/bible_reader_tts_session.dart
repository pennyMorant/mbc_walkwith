import 'dart:async';

import 'package:flutter/foundation.dart';

import '../../../../core/media/app_media_session.dart';
import '../../data/bible_tts_controller.dart';
import '../../domain/bible_reading_source.dart';
import '../../domain/bible_translation.dart';
import '../../domain/bible_tts_rate.dart';
import '../../domain/bible_tts_state.dart';
import '../../domain/bible_verse.dart';
import 'bible_tts_media_bridge.dart';
import 'bible_tts_verse_choice.dart';

/// The passage being read aloud, and why the reader opened it.
typedef _ActivePassage = ({
  BibleTranslation translation,
  String bookId,
  String bookName,
  int chapter,
  List<BibleVerse> verses,
  BibleReadingSource source,
});

/// Records a verse that started; the callee decides by [source] whether it
/// counts as the member's own reading progress.
typedef BibleTtsVerseRecorder = Future<void> Function({
  required String bookId,
  required int chapter,
  required BibleTtsVerse verse,
  required BibleReadingSource source,
});

class BibleReaderTtsSession extends ChangeNotifier {
  BibleReaderTtsSession({
    required Future<void> Function(double rate) saveRate,
    required BibleTtsVerseRecorder recordVerseProgress,
    double initialRate = bibleTtsDefaultRate,
    TtsPlaybackEngineFactory? engineFactory,
    AppMediaSession? mediaSession,
  }) : _saveRate = saveRate,
       _recordVerseProgress = recordVerseProgress,
       state = BibleTtsState.initial(rate: initialRate) {
    _mediaBridge = BibleTtsMediaBridge(
      mediaSession: mediaSession,
      onPlay: _playFromMediaControls,
      onPause: pause,
      onStop: stop,
      onMove: _moveFromMediaControls,
    );
    _controller = BibleTtsController(
      initialRate: initialRate,
      onStateChanged: _setState,
      engineFactory: engineFactory,
    );
  }

  final Future<void> Function(double rate) _saveRate;
  final BibleTtsVerseRecorder _recordVerseProgress;
  late final BibleTtsController _controller;
  late final BibleTtsMediaBridge _mediaBridge;
  BibleTtsState state;
  bool _disposed = false;
  _ActivePassage? _active;

  /// The latest start, null once stopped. A start first waits for the media
  /// session, which stops a sermon that is playing; stopping or starting
  /// again meanwhile cancels it.
  Object? _latestStart;

  bool get hasActivePassage => _active != null;

  /// Whether [bookId] [chapter] of [translationId] read for [source] is the
  /// passage being read aloud. A reader binds to reading aloud only then:
  /// the same chapter read for another reason, such as a plan day, is not
  /// its reading, nor is it in another translation (verse ids are the same
  /// in every pack, and the reader's translation follows the App language,
  /// which can change while it is open).
  bool isActivePassage({
    required String translationId,
    required String bookId,
    required int chapter,
    required BibleReadingSource source,
  }) {
    final active = _active;
    return active != null &&
        active.translation.id == translationId &&
        active.bookId == bookId &&
        active.chapter == chapter &&
        active.source == source;
  }

  Future<void> restoreSavedRate(double? savedRate) async {
    if (savedRate == null) {
      return;
    }
    final nextRate = _clampRate(savedRate);
    await _runTtsAction(() => _controller.setRate(nextRate));
  }

  Future<void> updateRate(double rate) async {
    final nextRate = _clampRate(rate);
    try {
      await _controller.setRate(nextRate);
      await _saveRate(nextRate);
    } on BibleTtsException {
      // The controller already published the recoverable error state.
    }
  }

  Future<void> play({
    required List<BibleVerse> verses,
    required BibleTranslation translation,
    required String bookId,
    required String bookName,
    required int chapter,
    required BibleReadingSource source,
    int? firstVisibleVerseIndex,
  }) async {
    if (verses.isEmpty) {
      return;
    }

    // A reader of another chapter, translation or reading source starts its
    // own reading aloud from its visible verse, which stops the one running.
    final samePassage = isActivePassage(
      translationId: translation.id,
      bookId: bookId,
      chapter: chapter,
      source: source,
    );
    final startIndex = bibleTtsStartIndex(
      verses: verses,
      state: state,
      samePassage: samePassage,
      firstVisibleVerseIndex: firstVisibleVerseIndex,
    );
    await _runTtsAction(
      () => _speakFromIndex((
        translation: translation,
        bookId: bookId,
        bookName: bookName,
        chapter: chapter,
        verses: verses,
        source: source,
      ), startIndex),
    );
  }

  Future<void> pause() async {
    if (state.status != BibleTtsStatus.speaking) {
      return;
    }
    await _runTtsAction(_controller.pause);
  }

  Future<void> stop() async {
    _latestStart = null;
    await _runTtsAction(_controller.stop);
  }

  Future<void> moveBy({
    required int delta,
    required List<BibleVerse> verses,
    required BibleTranslation translation,
    required String bookId,
    required String bookName,
    required int chapter,
    required BibleReadingSource source,
  }) async {
    // A reader moves only its own reading aloud.
    if (verses.isEmpty ||
        !isActivePassage(
          translationId: translation.id,
          bookId: bookId,
          chapter: chapter,
          source: source,
        )) {
      return;
    }
    await _moveWithin((
      translation: translation,
      bookId: bookId,
      bookName: bookName,
      chapter: chapter,
      verses: verses,
      source: source,
    ), delta);
  }

  Future<void> _moveWithin(_ActivePassage passage, int delta) async {
    final currentIndex = state.currentVerseIndex ?? 0;
    final nextIndex =
        bibleTtsIndexWithText(
          passage.verses,
          currentIndex + delta,
          step: delta.sign,
        ) ??
        currentIndex;
    await _runTtsAction(() => _speakFromIndex(passage, nextIndex));
  }

  @override
  void dispose() {
    _disposed = true;
    _latestStart = null;
    _mediaBridge.release();
    unawaited(_controller.dispose());
    super.dispose();
  }

  Future<void> _speakFromIndex(_ActivePassage passage, int startIndex) async {
    final start = _latestStart = Object();
    _active = passage;
    final (:translation, :bookId, :bookName, :chapter, :verses, :source) =
        passage;
    final requestedIndex = startIndex.clamp(0, verses.length - 1).toInt();
    final safeIndex =
        bibleTtsIndexWithText(verses, requestedIndex, step: 1) ??
        requestedIndex;
    final activated = await _mediaBridge.activate(
      translation: translation,
      bookId: bookId,
      bookName: bookName,
      chapter: chapter,
      verses: verses,
      verseIndex: safeIndex,
    );
    if (!identical(start, _latestStart)) {
      if (_latestStart == null) {
        _mediaBridge.release();
      }
      return;
    }
    if (!activated) {
      return;
    }
    await _controller.speak(
      verses: [
        for (final verse in verses)
          BibleTtsVerse(id: verse.id, number: verse.number, text: verse.text),
      ],
      textLocale: translation.localeCode,
      startIndex: safeIndex,
      onVerseStarted: (verse, index) {
        // Runs while the verse is read; the callback handles its failures.
        unawaited(
          _recordVerseProgress(
            bookId: bookId,
            chapter: chapter,
            verse: verse,
            source: source,
          ),
        );
      },
    );
  }

  double _clampRate(double rate) {
    return rate.clamp(bibleTtsMinRate, bibleTtsMaxRate).toDouble();
  }

  Future<void> _runTtsAction(Future<void> Function() action) async {
    try {
      await action();
    } on BibleTtsException {
      // The controller already published the recoverable error state.
    }
  }

  void _setState(BibleTtsState nextState) {
    state = nextState;
    _mediaBridge.sync(nextState);
    if (!_disposed) {
      notifyListeners();
    }
  }

  Future<void> _playFromMediaControls() async {
    final passage = _active;
    if (passage == null || passage.verses.isEmpty) {
      return;
    }
    final index = (state.currentVerseIndex ?? 0).clamp(
      0,
      passage.verses.length - 1,
    );
    await _runTtsAction(() => _speakFromIndex(passage, index));
  }

  Future<void> _moveFromMediaControls(int delta) async {
    final passage = _active;
    if (passage == null || passage.verses.isEmpty) {
      return;
    }
    await _moveWithin(passage, delta);
  }
}
