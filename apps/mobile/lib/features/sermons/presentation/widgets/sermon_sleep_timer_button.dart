import 'package:flutter/material.dart';

import '../../../../shared/utils/app_formatters.dart';
import '../../application/player/sermon_sleep_timer.dart';

/// Opens the sleep timer; shows the remaining time while a timer is active.
class SermonSleepTimerButton extends StatelessWidget {
  const SermonSleepTimerButton({
    super.key,
    required this.state,
    required this.tooltip,
    required this.onPressed,
  });

  final SermonSleepTimerState state;
  final String tooltip;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    final textTheme = Theme.of(context).textTheme;

    if (!state.isActive) {
      return IconButton(
        tooltip: tooltip,
        visualDensity: VisualDensity.compact,
        onPressed: onPressed,
        icon: const Icon(Icons.bedtime_outlined, size: 20),
      );
    }

    final label = state.mode == SermonSleepTimerMode.endOfSermon
        ? 'END'
        : formatDurationClock(state.remaining ?? Duration.zero);

    return Tooltip(
      message: tooltip,
      child: InkWell(
        borderRadius: BorderRadius.circular(999),
        onTap: onPressed,
        child: DecoratedBox(
          decoration: BoxDecoration(
            color: colorScheme.primaryContainer,
            borderRadius: BorderRadius.circular(999),
          ),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(
                  Icons.bedtime_rounded,
                  size: 15,
                  color: colorScheme.onPrimaryContainer,
                ),
                const SizedBox(width: 4),
                Text(
                  label,
                  style: textTheme.labelSmall?.copyWith(
                    color: colorScheme.onPrimaryContainer,
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
