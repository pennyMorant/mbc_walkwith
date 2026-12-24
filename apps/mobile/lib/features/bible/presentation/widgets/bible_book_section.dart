import 'package:flutter/material.dart';

import '../../../../l10n/app_localizations.dart';
import '../../../../shared/widgets/md3_expressive.dart';
import '../../../../theme/app_colors.dart';
import '../../domain/bible_book.dart';
import 'bible_book_bento_row.dart';
import 'bible_book_category_header_meta.dart';
import 'bible_single_book_section.dart';

class BibleBookSection extends StatelessWidget {
  const BibleBookSection({
    super.key,
    required this.title,
    required this.books,
    required this.currentBookId,
    required this.useEnglishNames,
    required this.onBookSelected,
    this.isExpanded = true,
    this.onToggleExpanded,
    this.index = 0,
    this.totalCount = 1,
  });

  final String title;
  final List<BibleBook> books;
  final String? currentBookId;
  final bool useEnglishNames;
  final ValueChanged<BibleBook> onBookSelected;
  final bool isExpanded;
  final VoidCallback? onToggleExpanded;
  final int index;
  final int totalCount;

  @override
  Widget build(BuildContext context) {
    if (books.isEmpty) {
      return const SliverToBoxAdapter(child: SizedBox.shrink());
    }

    final l10n = AppLocalizations.of(context)!;
    final theme = Theme.of(context);
    final colorScheme = theme.colorScheme;
    final cardRadius = Md3ExpressiveTokens.segmentedRadius(index, totalCount);
    final topGap = index == 0 ? 4.0 : 6.0;

    if (books.length == 1) {
      return BibleSingleBookSection(
        title: title,
        book: books.first,
        currentBookId: currentBookId,
        useEnglishNames: useEnglishNames,
        onBookSelected: onBookSelected,
        cardRadius: cardRadius,
        topGap: topGap,
      );
    }

    final hasCurrent = books.any((book) => book.id == currentBookId);
    final expandedContainerColor = colorScheme.isLight
        ? colorScheme.surfaceContainer
        : colorScheme.surfaceContainerLow;
    final nestedRowColor = colorScheme.isLight
        ? colorScheme.surfaceContainerLowest
        : colorScheme.surfaceContainerHigh;

    return SliverPadding(
      padding: EdgeInsets.fromLTRB(20, topGap, 20, 0),
      sliver: SliverToBoxAdapter(
        child: Material(
          color: isExpanded
              ? expandedContainerColor
              : colorScheme.tintedCardColor,
          animationDuration: const Duration(milliseconds: 200),
          borderRadius: cardRadius,
          clipBehavior: Clip.antiAlias,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              InkWell(
                onTap: onToggleExpanded,
                child: ConstrainedBox(
                  constraints: const BoxConstraints(minHeight: 68),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 20,
                      vertical: 22,
                    ),
                    child: Row(
                      children: [
                        Expanded(
                          child: BibleBookCategoryHeaderMeta(
                            title: title,
                            countLabel: l10n.bibleBookCountLabel(books.length),
                            hasCurrentDot: hasCurrent && !isExpanded,
                            selected: false,
                          ),
                        ),
                        const SizedBox(width: 10),
                        AnimatedRotation(
                          turns: isExpanded ? 0.5 : 0,
                          duration: const Duration(milliseconds: 200),
                          curve: Curves.easeOutCubic,
                          child: Icon(
                            Icons.expand_more_rounded,
                            size: 28,
                            color: colorScheme.onSurfaceVariant,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
              AnimatedCrossFade(
                firstChild: const SizedBox.shrink(),
                secondChild: Padding(
                  padding: const EdgeInsets.fromLTRB(10, 2, 10, 12),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      for (var i = 0; i < books.length; i++) ...[
                        BibleBookBentoRow(
                          book: books[i],
                          index: i,
                          totalCount: books.length,
                          selected: books[i].id == currentBookId,
                          useEnglishNames: useEnglishNames,
                          backgroundColor: nestedRowColor,
                          onTap: () => onBookSelected(books[i]),
                        ),
                        if (i < books.length - 1) const SizedBox(height: 6),
                      ],
                    ],
                  ),
                ),
                crossFadeState: isExpanded
                    ? CrossFadeState.showSecond
                    : CrossFadeState.showFirst,
                duration: const Duration(milliseconds: 200),
                sizeCurve: Curves.easeOutCubic,
              ),
            ],
          ),
        ),
      ),
    );
  }
}
