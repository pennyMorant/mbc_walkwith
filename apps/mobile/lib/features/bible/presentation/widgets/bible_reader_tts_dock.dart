import 'package:flutter/material.dart';

import '../bible_reader_tts_actions.dart';
import 'bible_tts_bar.dart';

/// The bottom of the reader: [BibleTtsBar] while reading aloud of the
/// reader's passage is under way, nothing otherwise. It sits below the
/// chapter, so the last verse scrolls clear of it. It slides in and out,
/// at once when the system asks for reduced motion.
class BibleReaderTtsDock extends StatelessWidget {
  const BibleReaderTtsDock({super.key, required this.actions});

  /// Null while the chapter cannot be read aloud.
  final BibleReaderTtsActions? actions;

  @override
  Widget build(BuildContext context) {
    final actions = this.actions;
    final state = actions?.state;
    final reduceMotion = MediaQuery.disableAnimationsOf(context);

    return AnimatedSwitcher(
      duration: reduceMotion
          ? Duration.zero
          : const Duration(milliseconds: 220),
      switchInCurve: Curves.easeOutCubic,
      switchOutCurve: Curves.easeInCubic,
      transitionBuilder: (child, animation) => SizeTransition(
        sizeFactor: animation,
        axisAlignment: -1,
        child: child,
      ),
      child: actions != null && state != null && state.isUnderway
          ? BibleTtsBar(
              key: const ValueKey('reader-tts-bar'),
              status: state.status,
              errorCode: state.errorCode,
              rate: state.rate,
              currentVerseNumber: actions.currentVerseNumber,
              onPlay: actions.play,
              onPause: actions.pause,
              onStop: actions.stop,
              onPrevious: actions.previous,
              onNext: actions.next,
              onRateChanged: actions.setRate,
            )
          : const SizedBox(
              key: ValueKey('reader-tts-none'),
              width: double.infinity,
            ),
    );
  }
}
