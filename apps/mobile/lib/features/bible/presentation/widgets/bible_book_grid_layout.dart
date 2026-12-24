import 'package:flutter/material.dart';

import '../../../../l10n/app_localizations.dart';
import '../../domain/bible_book.dart';
import '../bible_book_display.dart';

/// Space between book cells, across and down.
const double bibleBookGridGap = 8;

/// Horizontal padding inside a book cell.
const double bibleBookCellPadding = 12;

/// The reading dot before the name of the book being read, and its gap.
const double bibleBookMarkerSize = 9;
const double bibleBookMarkerGap = 6;

/// The most book cells in one row.
const int bibleBookGridMaxColumns = 3;

/// Above this text scale a book name must fit on one line of its cell.
const double bibleBookOneLineTextScale = 1.3;

TextStyle? bibleBookNameStyle(ThemeData theme, {required bool selected}) {
  final colorScheme = theme.colorScheme;
  return theme.textTheme.titleMedium?.copyWith(
    color: selected ? colorScheme.primary : colorScheme.onSurface,
    fontWeight: selected ? FontWeight.w800 : FontWeight.w700,
  );
}

TextStyle? bibleBookCountStyle(ThemeData theme) {
  return theme.textTheme.labelMedium?.copyWith(
    color: theme.colorScheme.onSurfaceVariant,
  );
}

/// The one column count for a testament's book grid [width] wide: the most
/// columns, up to [bibleBookGridMaxColumns], at which every name in [books]
/// fits its cell in two lines (one line above [bibleBookOneLineTextScale])
/// without breaking a Latin word, and every chapter count on one line.
/// Chinese names may break between any two characters.
int bibleBookGridColumns(
  BuildContext context, {
  required double width,
  required List<BibleBook> books,
  required String? currentBookId,
  required bool useEnglishNames,
}) {
  final theme = Theme.of(context);
  final l10n = AppLocalizations.of(context)!;
  final fit = _TextFit(
    scaler: MediaQuery.textScalerOf(context),
    direction: Directionality.of(context),
    locale: Localizations.maybeLocaleOf(context),
  );
  final nameLines = fit.scaler.scale(1) > bibleBookOneLineTextScale ? 1 : 2;
  final countStyle = bibleBookCountStyle(theme);

  for (var columns = bibleBookGridMaxColumns; columns > 1; columns--) {
    final cellWidth = (width - bibleBookGridGap * (columns - 1)) / columns;
    final textWidth = cellWidth - bibleBookCellPadding * 2;
    final fitsEveryBook = books.every((book) {
      final selected = book.id == currentBookId;
      return fit.fits(
            bibleBookDisplayName(book, useEnglishNames: useEnglishNames),
            bibleBookNameStyle(theme, selected: selected),
            width: selected
                ? textWidth - bibleBookMarkerSize - bibleBookMarkerGap
                : textWidth,
            maxLines: nameLines,
          ) &&
          fit.fits(
            l10n.bibleChapterCountLabel(book.chapterCount),
            countStyle,
            width: textWidth,
            maxLines: 1,
          );
    });
    if (fitsEveryBook) {
      return columns;
    }
  }
  return 1;
}

class _TextFit {
  _TextFit({required this.scaler, required this.direction, this.locale});

  final TextScaler scaler;
  final TextDirection direction;
  final Locale? locale;

  static final _cjk = RegExp(r'[\u3000-\u9fff\uf900-\ufaff]');

  /// Whether [text] fits [width] in [maxLines] without breaking a Latin
  /// word: each word must fit the width on its own.
  bool fits(
    String text,
    TextStyle? style, {
    required double width,
    required int maxLines,
  }) {
    if (width <= 0) {
      return false;
    }
    for (final word in text.split(' ')) {
      if (word.isEmpty || _cjk.hasMatch(word)) {
        continue;
      }
      if (_layout(word, style, maxLines: 1).maxIntrinsicWidth > width) {
        return false;
      }
    }
    return !_layout(
      text,
      style,
      maxLines: maxLines,
      maxWidth: width,
    ).didExceedMaxLines;
  }

  ({double maxIntrinsicWidth, bool didExceedMaxLines}) _layout(
    String text,
    TextStyle? style, {
    required int maxLines,
    double maxWidth = double.infinity,
  }) {
    final painter = TextPainter(
      text: TextSpan(text: text, style: style),
      textDirection: direction,
      textScaler: scaler,
      locale: locale,
      maxLines: maxLines,
    )..layout(maxWidth: maxWidth);
    final measured = (
      maxIntrinsicWidth: painter.maxIntrinsicWidth,
      didExceedMaxLines: painter.didExceedMaxLines,
    );
    painter.dispose();
    return measured;
  }
}
