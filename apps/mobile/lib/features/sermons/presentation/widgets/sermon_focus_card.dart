import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';

import '../../../../l10n/app_localizations.dart';
import '../../../../shared/widgets/md3_expressive.dart';
import '../../domain/sermon.dart';
import '../../domain/sermon_focus.dart';
import '../../domain/sermon_progress_thresholds.dart';
import 'sermon_focus_button.dart';
import 'sermon_focus_card_parts.dart';
import 'sermon_meta_line.dart';

/// The one emphasised surface of the recent sermons: the sermon in the
/// player, the one to continue, or the latest. Its main button sits in the
/// same place at the same size in every state; only its label and icon
/// change. Tapping the rest of the card opens the sermon.
class SermonFocusCard extends StatelessWidget {
  const SermonFocusCard({
    super.key,
    required this.focus,
    required this.player,
    required this.savedPosition,
    required this.onOpen,
    required this.onTogglePlayback,
    required this.onRetry,
    this.livePosition,
  });

  final SermonFocus focus;
  final SermonPlayerSnapshot player;

  /// Where the member stopped, as saved on this device.
  final Duration savedPosition;

  /// The player's position while it holds this sermon.
  final ValueListenable<Duration>? livePosition;
  final VoidCallback onOpen;
  final VoidCallback onTogglePlayback;
  final VoidCallback onRetry;

  Sermon get _sermon => focus.sermon;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final theme = Theme.of(context);
    final colorScheme = theme.colorScheme;
    final onContainer = colorScheme.onPrimaryContainer;
    final muted = onContainer.withValues(alpha: 0.8);
    final holdsSermon = player.holds(_sermon);
    final reference = _sermon.primaryReference.trim();
    final isLive =
        focus.kind == SermonFocusKind.playing ||
        focus.kind == SermonFocusKind.paused;
    final showsProgress =
        _sermon.hasAudio &&
        (isLive ||
            SermonProgressThresholds.hasResumableProgress(
              duration: _sermon.duration,
              position: savedPosition,
            ));

    return Material(
      color: colorScheme.primaryContainer,
      borderRadius: BorderRadius.circular(Md3ExpressiveTokens.outerRadius),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onOpen,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 14, 16, 16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              // One line in every state, so the button below never moves.
              SermonFocusEyebrow(
                icon: _eyebrowIcon,
                label: _eyebrowLabel(l10n),
              ),
              const SizedBox(height: 8),
              Text(
                _sermon.title,
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: theme.textTheme.titleMedium?.copyWith(
                  color: onContainer,
                  fontWeight: FontWeight.w800,
                  height: 1.25,
                ),
              ),
              const SizedBox(height: 4),
              SermonMetaLine(
                parts: [_sermon.speaker],
                style: theme.textTheme.bodyMedium?.copyWith(color: muted),
              ),
              const SizedBox(height: 6),
              Wrap(
                spacing: 8,
                runSpacing: 4,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  if (reference.isNotEmpty)
                    SermonFocusReferenceChip(reference: reference),
                  SermonMetaLine(
                    parts: [
                      sermonDateLabel(context, _sermon),
                      sermonDurationLabel(_sermon),
                    ],
                    style: theme.textTheme.bodySmall?.copyWith(
                      color: muted,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ],
              ),
              if (!_sermon.hasAudio) ...[
                const SizedBox(height: 8),
                SermonFocusNotice(
                  icon: Icons.volume_off_outlined,
                  message: l10n.sermonAudioMissing,
                ),
              ],
              const SizedBox(height: 12),
              SermonFocusButton(
                icon: _buttonIcon,
                label: _buttonLabel(l10n),
                title: _sermon.title,
                busy:
                    holdsSermon &&
                    (player.isLoadingSource || player.isBuffering),
                onPressed: !_sermon.hasAudio
                    ? onOpen
                    : holdsSermon &&
                          (player.isLoadingSource || player.hasLoadError)
                    ? null
                    : onTogglePlayback,
              ),
              if (holdsSermon && player.hasLoadError) ...[
                const SizedBox(height: 6),
                SermonFocusLoadError(onRetry: onRetry),
              ] else if (showsProgress) ...[
                const SizedBox(height: 10),
                SermonFocusProgress(
                  duration: _sermon.duration,
                  savedPosition: savedPosition,
                  livePosition: isLive ? livePosition : null,
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }

  IconData get _eyebrowIcon => switch (focus.kind) {
    SermonFocusKind.playing => Icons.graphic_eq_rounded,
    SermonFocusKind.paused => Icons.pause_rounded,
    SermonFocusKind.continueListening => Icons.headphones_rounded,
    SermonFocusKind.latest => Icons.new_releases_outlined,
  };

  String _eyebrowLabel(AppLocalizations l10n) => switch (focus.kind) {
    SermonFocusKind.playing => l10n.sermonPlayingLabel,
    SermonFocusKind.paused => l10n.sermonPausedLabel,
    SermonFocusKind.continueListening => l10n.sermonContinueListeningTitle,
    SermonFocusKind.latest => l10n.sermonFocusLatestLabel,
  };

  IconData get _buttonIcon {
    if (!_sermon.hasAudio) {
      return Icons.notes_rounded;
    }
    return switch (focus.kind) {
      SermonFocusKind.playing => Icons.pause_rounded,
      SermonFocusKind.latest when focus.isFinished => Icons.replay_rounded,
      _ => Icons.play_arrow_rounded,
    };
  }

  String _buttonLabel(AppLocalizations l10n) {
    if (!_sermon.hasAudio) {
      return l10n.sermonReadNotesAction;
    }
    return switch (focus.kind) {
      SermonFocusKind.playing => l10n.sermonPauseAction,
      SermonFocusKind.paused => l10n.sermonResumeAction,
      SermonFocusKind.continueListening => l10n.sermonContinueAction,
      SermonFocusKind.latest when focus.isFinished =>
        l10n.sermonPlayAgainAction,
      SermonFocusKind.latest => l10n.sermonPlayAction,
    };
  }
}
