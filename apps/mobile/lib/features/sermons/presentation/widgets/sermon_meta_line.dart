import 'package:flutter/material.dart';

import '../../../../shared/utils/app_formatters.dart';
import '../../domain/sermon.dart';

/// The sermon's date as the App shows dates, its text when it is no date, or
/// null when it has none.
String? sermonDateLabel(BuildContext context, Sermon sermon) {
  final parsed = DateTime.tryParse(sermon.date);
  if (parsed == null) {
    return sermon.date.trim().isEmpty ? null : sermon.date;
  }
  return formatDateOnly(context, parsed.toLocal());
}

/// The sermon's length, or null when it is unknown.
String? sermonDurationLabel(Sermon sermon) {
  return sermon.duration > Duration.zero
      ? formatDurationClock(sermon.duration)
      : null;
}

/// Sermon metadata joined by " · ". It wraps between the parts (and inside a
/// part longer than the line) instead of cutting any of them off.
class SermonMetaLine extends StatelessWidget {
  const SermonMetaLine({super.key, required this.parts, this.style});

  final List<String?> parts;
  final TextStyle? style;

  @override
  Widget build(BuildContext context) {
    final shown = [
      for (final part in parts)
        if (part != null && part.trim().isNotEmpty) part.trim(),
    ];
    if (shown.isEmpty) {
      return const SizedBox.shrink();
    }
    return Wrap(
      spacing: 4,
      runSpacing: 2,
      children: [
        for (var index = 0; index < shown.length; index += 1)
          Text(
            index < shown.length - 1 ? '${shown[index]} ·' : shown[index],
            style: style,
          ),
      ],
    );
  }
}
