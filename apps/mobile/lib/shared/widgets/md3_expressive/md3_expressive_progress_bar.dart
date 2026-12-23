import 'package:flutter/material.dart';

class Md3ExpressiveProgressBar extends StatelessWidget {
  const Md3ExpressiveProgressBar({
    super.key,
    required this.value,
    this.height = 7,
    this.fillColor,
    this.trackColor,
  });

  final double value;
  final double height;
  final Color? fillColor;
  final Color? trackColor;

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    final clamped = value.clamp(0.0, 1.0);

    return ClipRRect(
      borderRadius: BorderRadius.circular(999),
      child: LinearProgressIndicator(
        value: clamped,
        minHeight: height,
        backgroundColor:
            trackColor ??
            colorScheme.surfaceContainerHighest.withValues(alpha: 0.7),
        valueColor: AlwaysStoppedAnimation<Color>(
          fillColor ?? colorScheme.primary,
        ),
      ),
    );
  }
}
