import 'package:flutter/material.dart';

import '../../data/bible_book_intro_repository.dart';
import '../../domain/bible_book.dart';
import '../bible_book_display.dart';
import 'bible_book_intro_card.dart';
import 'chapter_grid_header.dart';
import 'chapter_number_grid.dart';
import 'chapter_range_chips.dart';

class ChapterGridSheet extends StatefulWidget {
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
  State<ChapterGridSheet> createState() => _ChapterGridSheetState();
}

class _ChapterGridSheetState extends State<ChapterGridSheet> {
  static const int _rangeChunkSize = 50;
  late int _rangeStart;
  String? _bookIntro;
  Locale? _loadedLocale;

  @override
  void initState() {
    super.initState();
    _rangeStart = _initialRangeStart();
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final locale = Localizations.localeOf(context);
    if (_loadedLocale != locale) {
      _loadedLocale = locale;
      _loadBookIntro(locale);
    }
  }

  @override
  void didUpdateWidget(covariant ChapterGridSheet oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.book.id != widget.book.id ||
        oldWidget.currentChapter != widget.currentChapter) {
      _rangeStart = _initialRangeStart();
    }
    if (oldWidget.book.id != widget.book.id) {
      final locale = _loadedLocale ?? Localizations.localeOf(context);
      _loadBookIntro(locale);
    }
  }

  void _loadBookIntro(Locale locale) {
    final cached = BibleBookIntroRepository.instance.introSync(
      widget.book.id,
      locale,
    );
    if (cached != null) {
      _bookIntro = cached;
      return;
    }
    final targetBookId = widget.book.id;
    BibleBookIntroRepository.instance.loadIntro(targetBookId, locale).then((
      intro,
    ) {
      if (!mounted || widget.book.id != targetBookId) {
        return;
      }
      if (intro != _bookIntro) {
        setState(() => _bookIntro = intro);
      }
    });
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
                  setState(() => _rangeStart = start);
                },
              ),
            ],
            const SizedBox(height: 16),
            Flexible(
              child: ChapterNumberGrid(
                bookName: bookName,
                startChapter: startChapter,
                visibleCount: visibleCount,
                isShortBook: isShortBook,
                textScale: textScale,
                currentChapter: widget.currentChapter,
                onChapterSelected: widget.onChapterSelected,
              ),
            ),
            if (_bookIntro != null && _bookIntro!.isNotEmpty) ...[
              const SizedBox(height: 14),
              BibleBookIntroCard(intro: _bookIntro!),
            ],
          ],
        ),
      ),
    );
  }
}
