import 'package:flutter/material.dart';

/// Chapter range choices for books with more chapters than one grid page.
class ChapterRangeChips extends StatelessWidget {
  const ChapterRangeChips({
    super.key,
    required this.chapterCount,
    required this.rangeChunkSize,
    required this.selectedStart,
    required this.onRangeSelected,
  });

  final int chapterCount;
  final int rangeChunkSize;
  final int selectedStart;
  final ValueChanged<int> onRangeSelected;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final colorScheme = theme.colorScheme;

    return SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      child: Row(
        children: [
          for (
            var start = 1;
            start <= chapterCount;
            start += rangeChunkSize
          ) ...[
            if (start > 1) const SizedBox(width: 8),
            ChoiceChip(
              label: Text(
                '$start–${(start + rangeChunkSize - 1).clamp(1, chapterCount)}',
              ),
              selected: selectedStart == start,
              showCheckmark: false,
              selectedColor: colorScheme.secondaryContainer,
              labelStyle: theme.textTheme.labelLarge?.copyWith(
                fontWeight: selectedStart == start
                    ? FontWeight.w800
                    : FontWeight.w700,
                color: selectedStart == start
                    ? colorScheme.onSecondaryContainer
                    : colorScheme.onSurfaceVariant,
              ),
              onSelected: (_) {
                onRangeSelected(start);
              },
            ),
          ],
        ],
      ),
    );
  }
}
