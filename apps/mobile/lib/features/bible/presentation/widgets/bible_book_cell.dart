import 'package:flutter/material.dart';

import '../../../../l10n/app_localizations.dart';
import '../../../../theme/app_colors.dart';
import '../../domain/bible_book.dart';
import '../bible_book_display.dart';
import 'bible_active_reading_dot.dart';
import 'bible_book_grid_layout.dart';

/// One book in the library grid: its name and, below it, its chapter count.
/// In a one-column grid the count sits to the right of the name while both
/// fit on one line.
class BibleBookCell extends StatelessWidget {
  const BibleBookCell({
    super.key,
    required this.book,
    required this.selected,
    required this.useEnglishNames,
    required this.singleColumn,
    required this.onTap,
  });

  final BibleBook book;

  /// Whether this is the book being read.
  final bool selected;
  final bool useEnglishNames;
  final bool singleColumn;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final theme = Theme.of(context);
    final colorScheme = theme.colorScheme;
    final nameStyle = bibleBookNameStyle(theme, selected: selected);
    final name = Text(
      bibleBookDisplayName(book, useEnglishNames: useEnglishNames),
      style: nameStyle,
    );
    final title = selected
        ? Row(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // Centred on the first line of the name.
              SizedBox(
                height:
                    MediaQuery.textScalerOf(context)
                        .scale(nameStyle?.fontSize ?? 16) *
                    (nameStyle?.height ?? 1.2),
                child: Center(
                  child: BibleActiveReadingDot(color: colorScheme.primary),
                ),
              ),
              const SizedBox(width: bibleBookMarkerGap),
              Flexible(child: name),
            ],
          )
        : name;
    final count = Text(
      l10n.bibleChapterCountLabel(book.chapterCount),
      style: bibleBookCountStyle(theme),
    );
    final radius = BorderRadius.circular(16);

    return Semantics(
      selected: selected,
      button: true,
      // The book being read keeps the cell surface: its dot and primary
      // title mark it, so the continue-reading card stays the one fill.
      child: Material(
        color: colorScheme.isLight
            ? colorScheme.surfaceContainerLowest
            : colorScheme.surfaceContainerHigh,
        borderRadius: radius,
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          borderRadius: radius,
          onTap: onTap,
          child: ConstrainedBox(
            constraints: const BoxConstraints(minHeight: 48),
            child: Padding(
              padding: EdgeInsets.symmetric(
                horizontal: bibleBookCellPadding,
                vertical: singleColumn ? 12 : 10,
              ),
              child: singleColumn
                  ? SizedBox(
                      width: double.infinity,
                      child: Wrap(
                        alignment: WrapAlignment.spaceBetween,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        spacing: 12,
                        runSpacing: 2,
                        children: [title, count],
                      ),
                    )
                  : Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      // Names start on one line and counts end on one line
                      // across a row of cells.
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [title, const SizedBox(height: 2), count],
                    ),
            ),
          ),
        ),
      ),
    );
  }
}
