import 'package:flutter/material.dart';

import '../../../../shared/widgets/app_skeleton.dart';
import '../../../../shared/widgets/md3_expressive.dart';
import '../../../../theme/app_colors.dart';

/// Loading placeholder for one Bible book category section.
class BibleBookSectionSkeleton extends StatelessWidget {
  const BibleBookSectionSkeleton({
    super.key,
    required this.index,
    required this.totalCount,
    required this.expandedRows,
  });

  final int index;
  final int totalCount;
  final int expandedRows;

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    final outerColor = expandedRows > 0
        ? (colorScheme.isLight
              ? colorScheme.surfaceContainer
              : colorScheme.surfaceContainerLow)
        : colorScheme.tintedCardColor;
    final innerColor = colorScheme.isLight
        ? colorScheme.surfaceContainerLowest
        : colorScheme.surfaceContainerHigh;

    return SliverPadding(
      padding: EdgeInsets.fromLTRB(
        20,
        index == 0 ? 4 : Md3ExpressiveTokens.seamGap,
        20,
        0,
      ),
      sliver: SliverToBoxAdapter(
        child: Material(
          color: outerColor,
          borderRadius: Md3ExpressiveTokens.segmentedRadius(index, totalCount),
          clipBehavior: Clip.antiAlias,
          child: Column(
            children: [
              const Padding(
                padding: EdgeInsets.symmetric(horizontal: 20, vertical: 22),
                child: Row(
                  children: [
                    AppSkeletonBox(width: 108, height: 22, borderRadius: 8),
                    Spacer(),
                    AppSkeletonBox(width: 56, height: 26, borderRadius: 999),
                  ],
                ),
              ),
              if (expandedRows > 0)
                Padding(
                  padding: const EdgeInsets.fromLTRB(10, 2, 10, 12),
                  child: Column(
                    children: [
                      for (var i = 0; i < expandedRows; i++) ...[
                        Material(
                          color: innerColor,
                          borderRadius: Md3ExpressiveTokens.segmentedRadius(
                            i,
                            expandedRows,
                            outer: Md3ExpressiveTokens.compactRadius,
                            inner: Md3ExpressiveTokens.innerRadius,
                          ),
                          child: const Padding(
                            padding: EdgeInsets.symmetric(
                              horizontal: 18,
                              vertical: 18,
                            ),
                            child: Row(
                              children: [
                                AppSkeletonBox(
                                  width: 124,
                                  height: 18,
                                  borderRadius: 6,
                                ),
                                Spacer(),
                                AppSkeletonBox(
                                  width: 48,
                                  height: 15,
                                  borderRadius: 6,
                                ),
                              ],
                            ),
                          ),
                        ),
                        if (i < expandedRows - 1) const SizedBox(height: 6),
                      ],
                    ],
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}
