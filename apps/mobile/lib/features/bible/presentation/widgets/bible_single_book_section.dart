import 'package:flutter/material.dart';

import '../../../../l10n/app_localizations.dart';
import '../../../../theme/app_colors.dart';
import '../../domain/bible_book.dart';
import '../bible_book_display.dart';
import 'bible_active_reading_dot.dart';
import 'bible_book_category_header_meta.dart';

/// A Bible book category that holds a single book, shown as one card that
/// opens the book directly instead of expanding.
class BibleSingleBookSection extends StatelessWidget {
  const BibleSingleBookSection({
    super.key,
    required this.title,
    required this.book,
    required this.currentBookId,
    required this.useEnglishNames,
    required this.onBookSelected,
    required this.cardRadius,
    required this.topGap,
  });

  final String title;
  final BibleBook book;
  final String? currentBookId;
  final bool useEnglishNames;
  final ValueChanged<BibleBook> onBookSelected;
  final BorderRadius cardRadius;
  final double topGap;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final theme = Theme.of(context);
    final colorScheme = theme.colorScheme;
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
          // The continue-reading card is the Study home's one filled
          // emphasis: the book being read keeps the neutral card and is
          // marked by its dot and a primary title.
          child: Material(
            color: colorScheme.tintedCardColor,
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
                            BibleBookCategoryHeaderMeta(
                              title: showDistinctTitle ? title : bookName,
                              countLabel: l10n.bibleChapterCountLabel(
                                book.chapterCount,
                              ),
                              hasCurrentDot: selected && !showDistinctTitle,
                              selected: selected && !showDistinctTitle,
                            ),
                            if (showDistinctTitle) ...[
                              const SizedBox(height: 8),
                              Row(
                                children: [
                                  if (selected) ...[
                                    BibleActiveReadingDot(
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
                                                ? colorScheme.primary
                                                : colorScheme.onSurface,
                                            fontWeight: selected
                                                ? FontWeight.w800
                                                : FontWeight.w700,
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
                        color: colorScheme.onSurfaceVariant,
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
}
