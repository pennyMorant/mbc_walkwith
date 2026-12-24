import 'package:flutter/material.dart';

import '../../../../l10n/app_localizations.dart';
import '../../domain/bible_tts_rate.dart';

/// The reading aloud speed, shown as "1x", which opens the speeds to pick
/// from ([bibleTtsSpeedChoices]). Disabled when [onRateChanged] is null.
class BibleTtsSpeedButton extends StatelessWidget {
  const BibleTtsSpeedButton({
    super.key,
    required this.rate,
    required this.onRateChanged,
  });

  final double rate;
  final ValueChanged<double>? onRateChanged;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final theme = Theme.of(context);
    final onRateChanged = this.onRateChanged;
    final speed = bibleTtsSpeedForRate(rate);

    return PopupMenuButton<double>(
      tooltip: l10n.bibleTtsSpeedTooltip,
      enabled: onRateChanged != null,
      onSelected: (choice) => onRateChanged?.call(bibleTtsRateForSpeed(choice)),
      itemBuilder: (context) => [
        for (final choice in bibleTtsSpeedChoices)
          CheckedPopupMenuItem<double>(
            value: choice,
            checked: (choice - speed).abs() < 0.01,
            child: Text(l10n.bibleTtsRateLabel(choice)),
          ),
      ],
      child: ConstrainedBox(
        constraints: const BoxConstraints(minWidth: 56, minHeight: 48),
        child: Center(
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 8),
            child: Text(
              l10n.bibleTtsRateLabel(speed),
              style: theme.textTheme.labelLarge?.copyWith(
                fontWeight: FontWeight.w800,
                color: onRateChanged == null
                    ? theme.colorScheme.onSurface.withValues(alpha: 0.38)
                    : theme.colorScheme.onSurface,
              ),
            ),
          ),
        ),
      ),
    );
  }
}
