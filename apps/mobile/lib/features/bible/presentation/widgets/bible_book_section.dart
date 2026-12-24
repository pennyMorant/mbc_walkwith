import 'package:flutter/material.dart';

import '../../../../l10n/app_localizations.dart';
import '../../../../shared/widgets/md3_expressive.dart';
import '../../../../theme/app_colors.dart';
import '../../domain/bible_book.dart';
import 'bible_book_category_header_meta.dart';
import 'bible_book_grid.dart';

/// One Bible book category: its title and book count, then all its books
/// in a grid of [columns] columns.
class BibleBookSection extends StatelessWidget {
  const BibleBookSection({
    super.key,
    required this.title,
    required this.books,
    required this.columns,
    required this.currentBookId,
    required this.useEnglishNames,
    required this.onBookSelected,
    this.index = 0,
    this.totalCount = 1,
  });

  final String title;
  final List<BibleBook> books;

  /// The testament's one column count (`bibleBookGridColumns` for
  /// [gridWidthFor] of the view), so every category lines up.
  final int columns;
  final String? currentBookId;
  final bool useEnglishNames;
  final ValueChanged<BibleBook> onBookSelected;
  final int index;
  final int totalCount;

  static const double _pagePadding = 20;
  static const double _cardPadding = 8;

  /// The width of a category's book grid in a view [viewWidth] wide.
  static double gridWidthFor(double viewWidth) {
    return viewWidth - 2 * (_pagePadding + _cardPadding);
  }

  @override
  Widget build(BuildContext context) {
    if (books.isEmpty) {
      return const SliverToBoxAdapter(child: SizedBox.shrink());
    }

    final l10n = AppLocalizations.of(context)!;
    final colorScheme = Theme.of(context).colorScheme;

    return SliverPadding(
      padding: EdgeInsets.fromLTRB(
        _pagePadding,
        index == 0 ? 4 : 6,
        _pagePadding,
        0,
      ),
      sliver: SliverToBoxAdapter(
        child: Material(
          color: colorScheme.isLight
              ? colorScheme.surfaceContainer
              : colorScheme.surfaceContainerLow,
          borderRadius: Md3ExpressiveTokens.segmentedRadius(index, totalCount),
          clipBehavior: Clip.antiAlias,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(
              _cardPadding,
              18,
              _cardPadding,
              _cardPadding,
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Padding(
                  padding: const EdgeInsets.fromLTRB(12, 0, 12, 14),
                  child: BibleBookCategoryHeaderMeta(
                    title: title,
                    countLabel: l10n.bibleBookCountLabel(books.length),
                  ),
                ),
                BibleBookGrid(
                  books: books,
                  columns: columns,
                  currentBookId: currentBookId,
                  useEnglishNames: useEnglishNames,
                  onBookSelected: onBookSelected,
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
