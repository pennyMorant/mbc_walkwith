import 'package:flutter/material.dart';

import '../../../../shared/widgets/app_skeleton.dart';
import '../../../../shared/widgets/md3_expressive.dart';
import '../../../../theme/app_colors.dart';
import '../../../bible/presentation/widgets/bible_book_grid_layout.dart';
import '../../../bible/presentation/widgets/bible_book_section_skeleton.dart';

class StudyLoadingView extends StatelessWidget {
  const StudyLoadingView({super.key});

  @override
  Widget build(BuildContext context) {
    // The book names are not loaded yet: Chinese names usually fit three
    // to a row and others two, and large text takes one.
    final columns =
        MediaQuery.textScalerOf(context).scale(1) > bibleBookOneLineTextScale
        ? 1
        : Localizations.localeOf(context).languageCode == 'zh'
        ? 3
        : 2;

    // The New Testament's first categories: the Gospels, Acts, and the
    // start of Paul's letters.
    return AppSkeletonGroup(
      child: CustomScrollView(
        physics: const NeverScrollableScrollPhysics(),
        slivers: [
          const SliverToBoxAdapter(child: ContinueReadingCardSkeleton()),
          const SliverToBoxAdapter(child: _TestamentSkeleton()),
          for (final (index, cellCount) in const [(0, 4), (1, 1), (2, 6)])
            BibleBookSectionSkeleton(
              index: index,
              totalCount: 3,
              cellCount: cellCount,
              columns: columns,
            ),
          const SliverToBoxAdapter(child: SizedBox(height: 24)),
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
              // The selected testament is a neutral selection, not the
              // screen's accent fill.
              color: colorScheme.secondaryContainer.withValues(alpha: 0.6),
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
