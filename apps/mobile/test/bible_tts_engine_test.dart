import 'dart:async';

import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_tts/flutter_tts.dart';
import 'package:mbc_walkwith/features/bible/data/bible_tts_engine.dart';

void main() {
  test('an utterance the system engine fails ends the awaited speak', () async {
    final tts = _AndroidLikeFlutterTts();
    final engine = FlutterTtsPlaybackEngine(tts);

    final speaking = engine.speak('1. In the beginning');
    await Future<void>.delayed(Duration.zero);
    // As flutter_tts on Android: `speak.onError` reaches the error handler,
    // and the speak call itself never answers.
    tts.errorHandler!('Error from TextToSpeech (speak) - -4');

    await expectLater(speaking, throwsA(isA<TtsSpeakFailed>()));
  });

  test('a finished utterance still answers with its result', () async {
    final tts = _AndroidLikeFlutterTts();
    final engine = FlutterTtsPlaybackEngine(tts);

    final speaking = engine.speak('1. In the beginning');
    await Future<void>.delayed(Duration.zero);
    tts.finish(1);
    await Future<void>.delayed(Duration.zero);
    // A later error belongs to no utterance and changes nothing.
    tts.errorHandler!('Error from TextToSpeech (speak) - -4');

    expect(await speaking, 1);
  });
}

class _AndroidLikeFlutterTts extends Fake implements FlutterTts {
  final _utterances = <Completer<dynamic>>[];

  @override
  ErrorHandler? errorHandler;

  @override
  void setErrorHandler(ErrorHandler handler) => errorHandler = handler;

  @override
  Future<dynamic> speak(String text, {bool focus = false}) {
    final utterance = Completer<dynamic>();
    _utterances.add(utterance);
    return utterance.future;
  }

  @override
  Future<dynamic> setSharedInstance(bool sharedSession) async => 1;

  void finish(Object result) => _utterances.last.complete(result);
}
