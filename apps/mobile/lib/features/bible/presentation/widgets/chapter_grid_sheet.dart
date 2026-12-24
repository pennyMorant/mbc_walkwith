import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../application/bible_knowledge_providers.dart';
import '../../domain/bible_book.dart';
import '../bible_book_display.dart';
import 'bible_book_intro_card.dart';
import 'chapter_grid_header.dart';
import 'chapter_number_grid.dart';
import 'chapter_range_chips.dart';

class ChapterGridSheet extends ConsumerStatefulWidget {
  const ChapterGridSheet({
    super.key,
    required this.book,
    required this.useEnglishNames,
    required this.onChapterSelected,
    this.currentChapter,
  });

  final BibleBook book;
  final bool useEnglishNames;
  final ValueChanged<int> onChapterSelected;
  final int? currentChapter;

  @override
  ConsumerState<ChapterGridSheet> createState() => _ChapterGridSheetState();
}

class _ChapterGridSheetState extends ConsumerState<ChapterGridSheet> {
  static const int _rangeChunkSize = 50;
  late int _rangeStart;

  /// Whether the grid still shows the range it opened on, where it brings
  /// the chapter being read into view; another range starts at the top.
  bool _onInitialRange = true;

  @override
  void initState() {
    super.initState();
    _rangeStart = _initialRangeStart();
  }

  @override
  void didUpdateWidget(covariant ChapterGridSheet oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.book.id != widget.book.id ||
        oldWidget.currentChapter != widget.currentChapter) {
      _rangeStart = _initialRangeStart();
      _onInitialRange = true;
    }
  }

  int _initialRangeStart() {
    if (widget.book.chapterCount <= _rangeChunkSize) {
      return 1;
    }
    final current = widget.currentChapter;
    if (current != null &&
        current >= 1 &&
        current <= widget.book.chapterCount) {
      return ((current - 1) ~/ _rangeChunkSize) * _rangeChunkSize + 1;
    }
    return 1;
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final colorScheme = theme.colorScheme;
    final bottomPadding = MediaQuery.paddingOf(context).bottom;
    final maxHeight = MediaQuery.sizeOf(context).height * 0.78;
    final textScale = MediaQuery.textScalerOf(context).scale(1);
    final bookName = bibleBookDisplayName(
      widget.book,
      useEnglishNames: widget.useEnglishNames,
    );
    final bookIntro = ref
        .watch(
          bibleBookIntroProvider((
            bookId: widget.book.id,
            locale: Localizations.localeOf(context),
          )),
        )
        .value;
    final isShortBook = widget.book.chapterCount <= 6;
    final hasRanges = widget.book.chapterCount > _rangeChunkSize;
    final startChapter = hasRanges ? _rangeStart : 1;
    final endChapter = hasRanges
        ? (_rangeStart + _rangeChunkSize - 1).clamp(1, widget.book.chapterCount)
        : widget.book.chapterCount;
    final visibleCount = endChapter - startChapter + 1;

    return ConstrainedBox(
      constraints: BoxConstraints(maxHeight: maxHeight),
      child: Padding(
        padding: EdgeInsets.fromLTRB(20, 0, 20, 16 + bottomPadding),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Center(
              child: Container(
                width: 36,
                height: 4,
                margin: const EdgeInsets.only(top: 10, bottom: 14),
                decoration: BoxDecoration(
                  color: colorScheme.outlineVariant,
                  borderRadius: BorderRadius.circular(999),
                ),
              ),
            ),
            ChapterGridHeader(
              bookName: bookName,
              bookChapterCount: widget.book.chapterCount,
              textScale: textScale,
            ),
            if (hasRanges) ...[
              const SizedBox(height: 12),
              ChapterRangeChips(
                chapterCount: widget.book.chapterCount,
                rangeChunkSize: _rangeChunkSize,
                selectedStart: _rangeStart,
                onRangeSelected: (start) {
                  setState(() {
                    _rangeStart = start;
                    _onInitialRange = false;
                  });
                },
              ),
            ],
            const SizedBox(height: 16),
            Flexible(
              child: ChapterNumberGrid(
                // A new range is a new grid, scrolled to its top.
                key: ValueKey(startChapter),
                bookName: bookName,
                startChapter: startChapter,
                visibleCount: visibleCount,
                isShortBook: isShortBook,
                currentChapter: widget.currentChapter,
                initialChapter: _onInitialRange ? widget.currentChapter : null,
                onChapterSelected: widget.onChapterSelected,
                footer: bookIntro != null && bookIntro.isNotEmpty
                    ? BibleBookIntroCard(intro: bookIntro)
                    : null,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
