import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';

import '../../../../l10n/app_localizations.dart';
import '../../../../shared/utils/app_formatters.dart';
import '../../../../shared/widgets/md3_expressive.dart';

/// Why the focus card shows its sermon: playing, paused, continue, latest.
/// It keeps to one line, so changing state never moves the card's button.
class SermonFocusEyebrow extends StatelessWidget {
  const SermonFocusEyebrow({
    super.key,
    required this.icon,
    required this.label,
  });

  final IconData icon;
  final String label;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final color = theme.colorScheme.primary;
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(icon, size: 18, color: color),
        const SizedBox(width: 6),
        Flexible(
          child: Text(
            label,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: theme.textTheme.labelLarge?.copyWith(
              color: color,
              fontWeight: FontWeight.w800,
            ),
          ),
        ),
      ],
    );
  }
}

class SermonFocusReferenceChip extends StatelessWidget {
  const SermonFocusReferenceChip({super.key, required this.reference});

  final String reference;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final colorScheme = theme.colorScheme;
    return DecoratedBox(
      decoration: BoxDecoration(
        color: colorScheme.primary.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(999),
      ),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
        child: Text(
          reference,
          style: theme.textTheme.labelSmall?.copyWith(
            color: colorScheme.onPrimaryContainer,
            fontWeight: FontWeight.w700,
          ),
        ),
      ),
    );
  }
}

/// A line about the sermon's audio, such as audio not uploaded yet.
class SermonFocusNotice extends StatelessWidget {
  const SermonFocusNotice({
    super.key,
    required this.icon,
    required this.message,
  });

  final IconData icon;
  final String message;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final color = theme.colorScheme.onPrimaryContainer.withValues(alpha: 0.8);
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Icon(icon, size: 18, color: color),
        const SizedBox(width: 6),
        Expanded(
          child: Text(
            message,
            style: theme.textTheme.bodySmall?.copyWith(
              color: color,
              fontWeight: FontWeight.w600,
            ),
          ),
        ),
      ],
    );
  }
}

/// How far the member is: the player's live position while it holds the
/// sermon, else where they stopped.
class SermonFocusProgress extends StatelessWidget {
  const SermonFocusProgress({
    super.key,
    required this.duration,
    required this.savedPosition,
    this.livePosition,
  });

  final Duration duration;
  final Duration savedPosition;
  final ValueListenable<Duration>? livePosition;

  @override
  Widget build(BuildContext context) {
    final listenable = livePosition;
    if (listenable == null) {
      return _build(context, savedPosition);
    }
    return ValueListenableBuilder<Duration>(
      valueListenable: listenable,
      builder: (context, position, _) => _build(context, position),
    );
  }

  Widget _build(BuildContext context, Duration position) {
    final theme = Theme.of(context);
    final colorScheme = theme.colorScheme;
    final progress = duration.inMilliseconds > 0
        ? position.inMilliseconds / duration.inMilliseconds
        : 0.0;
    return Row(
      children: [
        Expanded(
          child: Md3ExpressiveProgressBar(
            value: progress,
            height: 5,
            fillColor: colorScheme.primary,
            trackColor: colorScheme.onPrimaryContainer.withValues(alpha: 0.14),
          ),
        ),
        const SizedBox(width: 10),
        Text(
          '${formatDurationClock(position)} / ${formatDurationClock(duration)}',
          style: theme.textTheme.labelMedium?.copyWith(
            color: colorScheme.onPrimaryContainer,
            fontWeight: FontWeight.w700,
          ),
        ),
      ],
    );
  }
}

/// The sermon's audio could not be loaded: a short line and a retry.
class SermonFocusLoadError extends StatelessWidget {
  const SermonFocusLoadError({super.key, required this.onRetry});

  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final theme = Theme.of(context);
    final color = theme.colorScheme.error;
    return Row(
      children: [
        Icon(Icons.error_outline_rounded, size: 18, color: color),
        const SizedBox(width: 6),
        Expanded(
          child: Text(
            l10n.sermonAudioUnavailable,
            style: theme.textTheme.bodySmall?.copyWith(
              color: color,
              fontWeight: FontWeight.w600,
            ),
          ),
        ),
        TextButton.icon(
          onPressed: onRetry,
          icon: const Icon(Icons.refresh_rounded, size: 18),
          label: Text(l10n.retryAction),
        ),
      ],
    );
  }
}
