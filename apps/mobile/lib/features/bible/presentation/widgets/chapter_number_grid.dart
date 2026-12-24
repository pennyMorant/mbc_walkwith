import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../../../../l10n/app_localizations.dart';
import 'chapter_number_cell.dart';

/// The chapter buttons of the visible chapter range, then [footer] (the
/// book introduction), in one scroll view. On first show it brings
/// [initialChapter] into view, centred where it can be; with none it starts
/// at the top.
class ChapterNumberGrid extends StatefulWidget {
  const ChapterNumberGrid({
    super.key,
    required this.bookName,
    required this.startChapter,
    required this.visibleCount,
    required this.isShortBook,
    required this.currentChapter,
    required this.onChapterSelected,
    this.initialChapter,
    this.footer,
  });

  final String bookName;
  final int startChapter;
  final int visibleCount;

  /// A book of a few chapters, shown as two wide "Ch 1" cells per row.
  final bool isShortBook;

  /// The chapter being read, filled and marked.
  final int? currentChapter;
  final ValueChanged<int> onChapterSelected;
  final int? initialChapter;
  final Widget? footer;

  @override
  State<ChapterNumberGrid> createState() => _ChapterNumberGridState();
}

class _ChapterNumberGridState extends State<ChapterNumberGrid> {
  static const double _spacing = 8;
  final _controller = ScrollController();

  @override
  void initState() {
    super.initState();
    if (widget.initialChapter != null) {
      WidgetsBinding.instance.addPostFrameCallback((_) => _revealInitial());
    }
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  ({int columns, double cellHeight}) _layout(BuildContext context) {
    final scaler = MediaQuery.textScalerOf(context);
    final scale = scaler.scale(1);
    final style = Theme.of(context).textTheme.titleMedium;
    // The number's line and, for the chapter being read, the dot under it.
    final contentHeight =
        scaler.scale(style?.fontSize ?? 16) * (style?.height ?? 1.2) + 20;
    if (widget.isShortBook) {
      return (columns: 2, cellHeight: math.max(56, contentHeight));
    }
    return (
      columns: scale > 1.6
          ? 3
          : scale > 1.25
          ? 4
          : 5,
      cellHeight: math.max(48, contentHeight),
    );
  }

  void _revealInitial() {
    final chapter = widget.initialChapter;
    if (!mounted || chapter == null || !_controller.hasClients) {
      return;
    }
    final index = chapter - widget.startChapter;
    if (index < 0 || index >= widget.visibleCount) {
      return;
    }
    final layout = _layout(context);
    final position = _controller.position;
    final rowTop = (index ~/ layout.columns) * (layout.cellHeight + _spacing);
    final centred =
        rowTop - (position.viewportDimension - layout.cellHeight) / 2;
    _controller.jumpTo(centred.clamp(0, position.maxScrollExtent));
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final layout = _layout(context);

    return CustomScrollView(
      controller: _controller,
      shrinkWrap: true,
      slivers: [
        SliverGrid(
          gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
            crossAxisCount: layout.columns,
            mainAxisSpacing: _spacing,
            crossAxisSpacing: _spacing,
            mainAxisExtent: layout.cellHeight,
          ),
          delegate: SliverChildBuilderDelegate(
            childCount: widget.visibleCount,
            (context, index) {
              final chapter = widget.startChapter + index;
              return ChapterNumberCell(
                label: widget.isShortBook
                    ? l10n.bibleChapterChipLabel(chapter)
                    : '$chapter',
                semanticLabel: l10n.bibleChapterButtonSemanticLabel(
                  widget.bookName,
                  chapter,
                ),
                current: chapter == widget.currentChapter,
                onTap: () => widget.onChapterSelected(chapter),
              );
            },
          ),
        ),
        SliverPadding(
          padding: EdgeInsets.only(
            top: widget.footer == null ? 0 : 14,
            bottom: 4,
          ),
          sliver: SliverToBoxAdapter(child: widget.footer),
        ),
      ],
    );
  }
}
