import 'package:flutter/material.dart';

import '../../../../l10n/app_localizations.dart';
import '../../../../shared/widgets/app_button.dart';
import '../../../../shared/widgets/app_chip.dart';
import '../../../../theme/app_colors.dart';
import '../../data/bible_book_intro_repository.dart';
import '../../domain/bible_book.dart';
import '../bible_book_display.dart';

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
    final l10n = AppLocalizations.of(context)!;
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
            LayoutBuilder(
              builder: (context, constraints) {
                final stackHeader =
                    constraints.maxWidth < 300 || textScale > 1.15;
                final title = Text(
                  bookName,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: theme.textTheme.headlineSmall?.copyWith(
                    fontWeight: FontWeight.w800,
                  ),
                );
                final chapterCount = AppChip(
                  label: l10n.bibleChapterCountLabel(widget.book.chapterCount),
                  selected: true,
                );

                if (stackHeader) {
                  return Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [title, const SizedBox(height: 8), chapterCount],
                  );
                }
                return Row(
                  children: [
                    Expanded(child: title),
                    const SizedBox(width: 12),
                    chapterCount,
                  ],
                );
              },
            ),
            if (hasRanges) ...[
              const SizedBox(height: 12),
              SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                child: Row(
                  children: [
                    for (
                      var start = 1;
                      start <= widget.book.chapterCount;
                      start += _rangeChunkSize
                    ) ...[
                      if (start > 1) const SizedBox(width: 8),
                      ChoiceChip(
                        label: Text(
                          '$start–${(start + _rangeChunkSize - 1).clamp(1, widget.book.chapterCount)}',
                        ),
                        selected: _rangeStart == start,
                        showCheckmark: false,
                        selectedColor: colorScheme.secondaryContainer,
                        labelStyle: theme.textTheme.labelLarge?.copyWith(
                          fontWeight: _rangeStart == start
                              ? FontWeight.w800
                              : FontWeight.w700,
                          color: _rangeStart == start
                              ? colorScheme.onSecondaryContainer
                              : colorScheme.onSurfaceVariant,
                        ),
                        onSelected: (_) {
                          setState(() => _rangeStart = start);
                        },
                      ),
                    ],
                  ],
                ),
              ),
            ],
            const SizedBox(height: 16),
            Flexible(
              child: LayoutBuilder(
                builder: (context, constraints) {
                  if (constraints.maxWidth <= 0) {
                    return const SizedBox.shrink();
                  }

                  final isNarrowOrLargeText =
                      constraints.maxWidth < 300 || textScale > 1.25;
                  final crossAxisCount = isShortBook
                      ? 2
                      : (isNarrowOrLargeText ? 3 : 4);
                  final childAspectRatio = isShortBook ? 2.1 : 1.32;
                  final isChinese = Localizations.localeOf(
                    context,
                  ).languageCode.startsWith('zh');

                  return GridView.builder(
                    shrinkWrap: true,
                    padding: const EdgeInsets.only(bottom: 4),
                    itemCount: visibleCount,
                    gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                      crossAxisCount: crossAxisCount,
                      mainAxisSpacing: 10,
                      crossAxisSpacing: 10,
                      childAspectRatio: childAspectRatio,
                    ),
                    itemBuilder: (context, index) {
                      final chapter = startChapter + index;
                      final chipLabel = isShortBook
                          ? (isChinese ? '第 $chapter 章' : 'Ch $chapter')
                          : '$chapter';
                      return AppButton(
                        label: chipLabel,
                        semanticLabel: l10n.bibleChapterButtonSemanticLabel(
                          bookName,
                          chapter,
                        ),
                        selected: chapter == widget.currentChapter,
                        variant: AppButtonVariant.tonal,
                        shape: AppButtonShape.stadium,
                        minHeight: isShortBook ? 54 : 52,
                        padding: EdgeInsets.zero,
                        backgroundColor: colorScheme.tintedCardColor,
                        foregroundColor: colorScheme.onSurface,
                        textStyle: theme.textTheme.titleMedium?.copyWith(
                          fontWeight: FontWeight.w800,
                        ),
                        onPressed: () => widget.onChapterSelected(chapter),
                      );
                    },
                  );
                },
              ),
            ),
            if (_bookIntro != null && _bookIntro!.isNotEmpty) ...[
              const SizedBox(height: 14),
              DecoratedBox(
                decoration: BoxDecoration(
                  color: colorScheme.surfaceContainerLow,
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: colorScheme.subtleOutline),
                ),
                child: Padding(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 14,
                    vertical: 12,
                  ),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Padding(
                        padding: const EdgeInsets.only(top: 2),
                        child: Icon(
                          Icons.menu_book_outlined,
                          size: 18,
                          color: colorScheme.primary,
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Text(
                          _bookIntro!,
                          maxLines: 3,
                          overflow: TextOverflow.ellipsis,
                          style: theme.textTheme.bodyMedium?.copyWith(
                            color: colorScheme.onSurfaceVariant,
                            height: 1.45,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}
