import 'package:flutter/material.dart';

import '../../../../l10n/app_localizations.dart';
import '../../../../shared/widgets/app_chip.dart';
import '../../../../shared/widgets/md3_expressive.dart';
import '../../../../theme/app_colors.dart';
import '../../domain/bible_book.dart';
import '../bible_book_display.dart';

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
      final book = books.first;
      final bookName = bibleBookDisplayName(
        book,
        useEnglishNames: useEnglishNames,
      );
      final selected = book.id == currentBookId;
      final showDistinctTitle = title != bookName;

      return SliverPadding(
        padding: EdgeInsets.fromLTRB(20, topGap, 20, 0),
        sliver: SliverToBoxAdapter(
          child: Semantics(
            selected: selected,
            button: true,
            child: Material(
              color: selected
                  ? colorScheme.primaryContainer.withValues(alpha: 0.72)
                  : colorScheme.tintedCardColor,
              borderRadius: cardRadius,
              clipBehavior: Clip.antiAlias,
              child: InkWell(
                borderRadius: cardRadius,
                onTap: () => onBookSelected(book),
                child: ConstrainedBox(
                  constraints: const BoxConstraints(minHeight: 72),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 20,
                      vertical: 22,
                    ),
                    child: Row(
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              _CategoryHeaderMeta(
                                title: showDistinctTitle ? title : bookName,
                                countLabel: l10n.bibleChapterCountLabel(
                                  book.chapterCount,
                                ),
                                hasCurrentDot: selected && !showDistinctTitle,
                                selected: selected,
                              ),
                              if (showDistinctTitle) ...[
                                const SizedBox(height: 8),
                                Row(
                                  children: [
                                    if (selected) ...[
                                      _ActiveReadingDot(
                                        color: colorScheme.primary,
                                      ),
                                      const SizedBox(width: 8),
                                    ],
                                    Expanded(
                                      child: Text(
                                        bookName,
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        style: theme.textTheme.titleMedium
                                            ?.copyWith(
                                              color: selected
                                                  ? colorScheme
                                                        .onPrimaryContainer
                                                  : colorScheme.onSurface,
                                              fontWeight: FontWeight.w700,
                                            ),
                                      ),
                                    ),
                                  ],
                                ),
                              ],
                            ],
                          ),
                        ),
                        const SizedBox(width: 10),
                        Icon(
                          Icons.chevron_right_rounded,
                          size: 24,
                          color: selected
                              ? colorScheme.onPrimaryContainer
                              : colorScheme.onSurfaceVariant,
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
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
                          child: _CategoryHeaderMeta(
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
                        _BibleBookBentoRow(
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

class _CategoryHeaderMeta extends StatelessWidget {
  const _CategoryHeaderMeta({
    required this.title,
    required this.countLabel,
    required this.hasCurrentDot,
    required this.selected,
  });

  final String title;
  final String countLabel;
  final bool hasCurrentDot;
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
              _ActiveReadingDot(color: colorScheme.primary),
              const SizedBox(width: 9),
            ],
            Flexible(
              child: Text(
                title,
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: theme.textTheme.titleLarge?.copyWith(
                  color: selected
                      ? colorScheme.onPrimaryContainer
                      : colorScheme.onSurface,
                  fontWeight: FontWeight.w800,
                ),
              ),
            ),
          ],
        );
        final countChip = AppChip(label: countLabel, selected: selected);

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

class _BibleBookBentoRow extends StatelessWidget {
  const _BibleBookBentoRow({
    required this.book,
    required this.index,
    required this.totalCount,
    required this.selected,
    required this.useEnglishNames,
    required this.backgroundColor,
    required this.onTap,
  });

  final BibleBook book;
  final int index;
  final int totalCount;
  final bool selected;
  final bool useEnglishNames;
  final Color backgroundColor;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final theme = Theme.of(context);
    final colorScheme = theme.colorScheme;
    final name = bibleBookDisplayName(book, useEnglishNames: useEnglishNames);
    final rowRadius = Md3ExpressiveTokens.segmentedRadius(
      index,
      totalCount,
      outer: Md3ExpressiveTokens.compactRadius,
      inner: Md3ExpressiveTokens.innerRadius,
    );

    return Semantics(
      selected: selected,
      button: true,
      child: Material(
        color: selected ? colorScheme.primaryContainer : backgroundColor,
        borderRadius: rowRadius,
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          borderRadius: rowRadius,
          onTap: onTap,
          child: ConstrainedBox(
            constraints: const BoxConstraints(minHeight: 60),
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 16),
              child: Row(
                children: [
                  if (selected) ...[
                    _ActiveReadingDot(color: colorScheme.primary),
                    const SizedBox(width: 10),
                  ],
                  Expanded(
                    child: Text(
                      name,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: theme.textTheme.titleMedium?.copyWith(
                        color: selected
                            ? colorScheme.onPrimaryContainer
                            : colorScheme.onSurface,
                        fontWeight: selected
                            ? FontWeight.w800
                            : FontWeight.w700,
                      ),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Text(
                    l10n.bibleChapterCountLabel(book.chapterCount),
                    style: theme.textTheme.bodyMedium?.copyWith(
                      color: selected
                          ? colorScheme.onPrimaryContainer.withValues(
                              alpha: 0.85,
                            )
                          : colorScheme.onSurfaceVariant,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  const SizedBox(width: 6),
                  Icon(
                    Icons.chevron_right_rounded,
                    size: 24,
                    color: selected
                        ? colorScheme.onPrimaryContainer
                        : colorScheme.onSurfaceVariant,
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _ActiveReadingDot extends StatelessWidget {
  const _ActiveReadingDot({required this.color});

  final Color color;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: 9,
      height: 9,
      child: DecoratedBox(
        decoration: BoxDecoration(color: color, shape: BoxShape.circle),
      ),
    );
  }
}
