import 'package:flutter/material.dart';

import '../../domain/bible_book.dart';
import 'bible_book_cell.dart';
import 'bible_book_grid_layout.dart';

/// A category's books in [columns] equal-width cells; the cells of a row
/// share the height of the tallest.
class BibleBookGrid extends StatelessWidget {
  const BibleBookGrid({
    super.key,
    required this.books,
    required this.columns,
    required this.currentBookId,
    required this.useEnglishNames,
    required this.onBookSelected,
  });

  final List<BibleBook> books;
  final int columns;
  final String? currentBookId;
  final bool useEnglishNames;
  final ValueChanged<BibleBook> onBookSelected;

  @override
  Widget build(BuildContext context) {
    Widget cell(BibleBook book) {
      return BibleBookCell(
        book: book,
        selected: book.id == currentBookId,
        useEnglishNames: useEnglishNames,
        singleColumn: columns == 1,
        onTap: () => onBookSelected(book),
      );
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        for (var start = 0; start < books.length; start += columns) ...[
          if (start > 0) const SizedBox(height: bibleBookGridGap),
          if (columns == 1)
            cell(books[start])
          else
            IntrinsicHeight(
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  for (var column = 0; column < columns; column++) ...[
                    if (column > 0) const SizedBox(width: bibleBookGridGap),
                    Expanded(
                      child: start + column < books.length
                          ? cell(books[start + column])
                          : const SizedBox.shrink(),
                    ),
                  ],
                ],
              ),
            ),
        ],
      ],
    );
  }
}
