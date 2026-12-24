import 'package:flutter/material.dart';

import '../../../../shared/widgets/app_skeleton.dart';
import '../../../../shared/widgets/md3_expressive.dart';
import '../../../../theme/app_colors.dart';
import 'bible_book_grid_layout.dart';

/// Loading placeholder for one Bible book category: its header and
/// [cellCount] book cells in a grid of [columns] columns, as
/// `BibleBookSection` lays them out.
class BibleBookSectionSkeleton extends StatelessWidget {
  const BibleBookSectionSkeleton({
    super.key,
    required this.index,
    required this.totalCount,
    required this.cellCount,
    required this.columns,
  });

  final int index;
  final int totalCount;
  final int cellCount;
  final int columns;

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    final cellColor = colorScheme.isLight
        ? colorScheme.surfaceContainerLowest
        : colorScheme.surfaceContainerHigh;
    final cell = Material(
      color: cellColor,
      borderRadius: BorderRadius.circular(16),
      child: Padding(
        padding: EdgeInsets.symmetric(
          horizontal: bibleBookCellPadding,
          vertical: columns == 1 ? 15 : 11,
        ),
        child: columns == 1
            ? const Row(
                children: [
                  AppSkeletonBox(width: 112, height: 18, borderRadius: 6),
                  Spacer(),
                  AppSkeletonBox(width: 56, height: 14, borderRadius: 6),
                ],
              )
            : const Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  AppSkeletonBox(width: 72, height: 18, borderRadius: 6),
                  SizedBox(height: 10),
                  AppSkeletonBox(width: 44, height: 12, borderRadius: 6),
                ],
              ),
      ),
    );

    return SliverPadding(
      padding: EdgeInsets.fromLTRB(20, index == 0 ? 4 : 6, 20, 0),
      sliver: SliverToBoxAdapter(
        child: Material(
          color: colorScheme.isLight
              ? colorScheme.surfaceContainer
              : colorScheme.surfaceContainerLow,
          borderRadius: Md3ExpressiveTokens.segmentedRadius(index, totalCount),
          clipBehavior: Clip.antiAlias,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(8, 18, 8, 8),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Padding(
                  padding: EdgeInsets.fromLTRB(12, 2, 12, 16),
                  child: Row(
                    children: [
                      AppSkeletonBox(width: 108, height: 22, borderRadius: 8),
                      Spacer(),
                      AppSkeletonBox(width: 56, height: 26, borderRadius: 999),
                    ],
                  ),
                ),
                for (var start = 0; start < cellCount; start += columns) ...[
                  if (start > 0) const SizedBox(height: bibleBookGridGap),
                  Row(
                    children: [
                      for (var column = 0; column < columns; column++) ...[
                        if (column > 0) const SizedBox(width: bibleBookGridGap),
                        Expanded(
                          child: start + column < cellCount
                              ? cell
                              : const SizedBox.shrink(),
                        ),
                      ],
                    ],
                  ),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }
}
