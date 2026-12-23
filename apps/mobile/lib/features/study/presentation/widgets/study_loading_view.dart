import 'package:flutter/material.dart';

import '../../../../shared/widgets/app_skeleton.dart';
import '../../../../shared/widgets/md3_expressive.dart';
import '../../../../theme/app_colors.dart';

class StudyLoadingView extends StatelessWidget {
  const StudyLoadingView({super.key});

  @override
  Widget build(BuildContext context) {
    return const AppSkeletonGroup(
      child: CustomScrollView(
        physics: NeverScrollableScrollPhysics(),
        slivers: [
          SliverToBoxAdapter(child: ContinueReadingCardSkeleton()),
          SliverToBoxAdapter(child: _TestamentSkeleton()),
          _CollapsibleCategorySkeleton(index: 0, totalCount: 3, expandedRows: 4),
          _CollapsibleCategorySkeleton(index: 1, totalCount: 3, expandedRows: 0),
          _CollapsibleCategorySkeleton(index: 2, totalCount: 3, expandedRows: 0),
          SliverToBoxAdapter(child: SizedBox(height: 24)),
        ],
      ),
    );
  }
}

class ContinueReadingCardSkeleton extends StatelessWidget {
  const ContinueReadingCardSkeleton({super.key});

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;

    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 4, 20, 14),
      child: Column(
        children: [
          Material(
            color: colorScheme.primaryContainer.withValues(alpha: 0.72),
            borderRadius: Md3ExpressiveTokens.segmentedRadius(0, 2),
            child: const Padding(
              padding: EdgeInsets.fromLTRB(16, 15, 14, 15),
              child: Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        AppSkeletonBox(width: 72, height: 12, borderRadius: 6),
                        SizedBox(height: 8),
                        AppSkeletonBox(width: 132, height: 22, borderRadius: 8),
                        SizedBox(height: 6),
                        AppSkeletonBox(width: 156, height: 14, borderRadius: 6),
                      ],
                    ),
                  ),
                  SizedBox(width: 12),
                  AppSkeletonBox(width: 76, height: 40, borderRadius: 999),
                ],
              ),
            ),
          ),
          const SizedBox(height: Md3ExpressiveTokens.seamGap),
          Row(
            children: [
              Expanded(
                child: Material(
                  color: colorScheme.tintedCardColor,
                  borderRadius: Md3ExpressiveTokens.bentoCellRadius(
                    isTop: false,
                    isBottom: true,
                    isLeft: true,
                    isRight: false,
                  ),
                  child: const Padding(
                    padding: EdgeInsets.all(13),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        AppSkeletonBox(width: 34, height: 34, borderRadius: 10),
                        SizedBox(height: 12),
                        AppSkeletonBox(width: 72, height: 15, borderRadius: 6),
                        SizedBox(height: 6),
                        AppSkeletonBox(width: 92, height: 12, borderRadius: 6),
                      ],
                    ),
                  ),
                ),
              ),
              const SizedBox(width: Md3ExpressiveTokens.seamGap),
              Expanded(
                child: Material(
                  color: colorScheme.tintedCardColor,
                  borderRadius: Md3ExpressiveTokens.bentoCellRadius(
                    isTop: false,
                    isBottom: true,
                    isLeft: false,
                    isRight: true,
                  ),
                  child: const Padding(
                    padding: EdgeInsets.all(13),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        AppSkeletonBox(width: 34, height: 34, borderRadius: 10),
                        SizedBox(height: 12),
                        AppSkeletonBox(width: 78, height: 15, borderRadius: 6),
                        SizedBox(height: 6),
                        AppSkeletonBox(width: 104, height: 12, borderRadius: 6),
                      ],
                    ),
                  ),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _TestamentSkeleton extends StatelessWidget {
  const _TestamentSkeleton();

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 6, 20, 8),
      child: Row(
        children: [
          Expanded(
            child: Material(
              color: colorScheme.primaryContainer.withValues(alpha: 0.6),
              borderRadius: Md3ExpressiveTokens.bentoCellRadius(
                isTop: true,
                isBottom: true,
                isLeft: true,
                isRight: false,
                outer: 18,
              ),
              child: const SizedBox(height: 46),
            ),
          ),
          const SizedBox(width: Md3ExpressiveTokens.seamGap),
          Expanded(
            child: Material(
              color: colorScheme.tintedCardColor,
              borderRadius: Md3ExpressiveTokens.bentoCellRadius(
                isTop: true,
                isBottom: true,
                isLeft: false,
                isRight: true,
                outer: 18,
              ),
              child: const SizedBox(height: 46),
            ),
          ),
        ],
      ),
    );
  }
}

class _CollapsibleCategorySkeleton extends StatelessWidget {
  const _CollapsibleCategorySkeleton({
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
