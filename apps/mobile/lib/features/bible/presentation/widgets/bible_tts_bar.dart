import 'package:flutter/material.dart';

import '../../../../l10n/app_localizations.dart';
import '../../../../theme/app_theme.dart';
import '../../domain/bible_tts_state.dart';
import 'bible_tts_speed_button.dart';

/// Reading aloud's controls, docked at the bottom of the reader above the
/// system inset while a reading is under way: the verse being read or any
/// error, then speed, previous verse, play or pause, next verse and stop.
class BibleTtsBar extends StatelessWidget {
  const BibleTtsBar({
    super.key,
    required this.status,
    required this.errorCode,
    required this.rate,
    required this.currentVerseNumber,
    required this.onPlay,
    required this.onPause,
    required this.onStop,
    required this.onPrevious,
    required this.onNext,
    required this.onRateChanged,
  });

  final BibleTtsStatus status;
  final String? errorCode;
  final double rate;
  final int? currentVerseNumber;
  final VoidCallback onPlay;
  final VoidCallback onPause;
  final VoidCallback onStop;
  final VoidCallback onPrevious;
  final VoidCallback onNext;
  final ValueChanged<double> onRateChanged;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final theme = Theme.of(context);
    final colorScheme = theme.colorScheme;
    final isLoading = status == BibleTtsStatus.loading;
    final isSpeaking = status == BibleTtsStatus.speaking;
    final canMove = isSpeaking || status == BibleTtsStatus.paused;
    final errorMessage = _errorMessage(l10n);

    return Material(
      color: colorScheme.surfaceContainerHigh,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(
          top: Radius.circular(AppTheme.cardRadius),
        ),
      ),
      child: SafeArea(
        top: false,
        minimum: const EdgeInsets.only(bottom: 8),
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  Icon(
                    Icons.record_voice_over,
                    size: 20,
                    color: colorScheme.primary,
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      _ttsTitle(l10n),
                      style: theme.textTheme.titleSmall?.copyWith(
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ),
                ],
              ),
              if (errorMessage != null) ...[
                const SizedBox(height: 6),
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Icon(
                      Icons.error_outline,
                      size: 18,
                      color: colorScheme.error,
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        errorMessage,
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: colorScheme.error,
                        ),
                      ),
                    ),
                  ],
                ),
              ],
              const SizedBox(height: 4),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  BibleTtsSpeedButton(
                    rate: rate,
                    onRateChanged: isLoading ? null : onRateChanged,
                  ),
                  IconButton.filledTonal(
                    tooltip: l10n.bibleTtsPreviousVerseTooltip,
                    onPressed: canMove ? onPrevious : null,
                    icon: const Icon(Icons.skip_previous),
                  ),
                  IconButton.filled(
                    tooltip: isSpeaking
                        ? l10n.bibleTtsPauseTooltip
                        : l10n.bibleTtsPlayTooltip,
                    onPressed: isLoading
                        ? null
                        : isSpeaking
                        ? onPause
                        : onPlay,
                    iconSize: 30,
                    icon: Icon(isSpeaking ? Icons.pause : Icons.play_arrow),
                  ),
                  IconButton.filledTonal(
                    tooltip: l10n.bibleTtsNextVerseTooltip,
                    onPressed: canMove ? onNext : null,
                    icon: const Icon(Icons.skip_next),
                  ),
                  // Stopping, also after an interruption or error, ends the
                  // reading and puts the bar away.
                  IconButton(
                    tooltip: l10n.bibleTtsStopTooltip,
                    onPressed: onStop,
                    icon: const Icon(Icons.stop),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }

  String _ttsTitle(AppLocalizations l10n) {
    final verseNumber = currentVerseNumber;
    if (status == BibleTtsStatus.paused && verseNumber != null) {
      return l10n.bibleTtsPausedVerse(verseNumber);
    }
    if (verseNumber != null) {
      return l10n.bibleTtsCurrentVerse(verseNumber);
    }
    return l10n.bibleTtsReadAloudAction;
  }

  String? _errorMessage(AppLocalizations l10n) {
    return switch (errorCode) {
      BibleTtsErrorCode.bibleTextMissing => l10n.bibleTtsErrorTextMissing,
      BibleTtsErrorCode.ttsLanguageUnavailable =>
        l10n.bibleTtsErrorLanguageUnavailable,
      BibleTtsErrorCode.ttsInterrupted => l10n.bibleTtsErrorInterrupted,
      BibleTtsErrorCode.ttsStartFailed => l10n.bibleTtsErrorStartFailed,
      BibleTtsErrorCode.ttsEngineUnavailable ||
      BibleTtsErrorCode.ttsDisposed => l10n.bibleTtsErrorEngineUnavailable,
      _ => null,
    };
  }
}
