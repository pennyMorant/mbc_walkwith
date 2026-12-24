import 'package:flutter/material.dart';

import '../../../../shared/widgets/app_chip.dart';
import 'bible_active_reading_dot.dart';

class BibleBookCategoryHeaderMeta extends StatelessWidget {
  const BibleBookCategoryHeaderMeta({
    super.key,
    required this.title,
    required this.countLabel,
    required this.hasCurrentDot,
    required this.selected,
  });

  final String title;
  final String countLabel;
  final bool hasCurrentDot;

  /// Whether the title names the book being read, which colours it primary.
  final bool selected;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final colorScheme = theme.colorScheme;
    final textScale = MediaQuery.textScalerOf(context).scale(1);

    return LayoutBuilder(
      builder: (context, constraints) {
        final stack = constraints.maxWidth < 220 || textScale > 1.15;
        final titleRow = Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            if (hasCurrentDot) ...[
              BibleActiveReadingDot(color: colorScheme.primary),
              const SizedBox(width: 9),
            ],
            Flexible(
              child: Text(
                title,
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: theme.textTheme.titleLarge?.copyWith(
                  color: selected ? colorScheme.primary : colorScheme.onSurface,
                  fontWeight: FontWeight.w800,
                ),
              ),
            ),
          ],
        );
        final countChip = AppChip(label: countLabel);

        if (stack) {
          return Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [titleRow, const SizedBox(height: 8), countChip],
          );
        }

        return Row(
          children: [
            Expanded(child: titleRow),
            const SizedBox(width: 10),
            countChip,
          ],
        );
      },
    );
  }
}
