import 'package:flutter/material.dart';

import '../../../../l10n/app_localizations.dart';
import '../../../../shared/widgets/app_button.dart';
import '../../../../theme/app_colors.dart';

/// The grid of chapter buttons for the visible chapter range.
class ChapterNumberGrid extends StatelessWidget {
  const ChapterNumberGrid({
    super.key,
    required this.bookName,
    required this.startChapter,
    required this.visibleCount,
    required this.isShortBook,
    required this.textScale,
    required this.currentChapter,
    required this.onChapterSelected,
  });

  final String bookName;
  final int startChapter;
  final int visibleCount;
  final bool isShortBook;
  final double textScale;
  final int? currentChapter;
  final ValueChanged<int> onChapterSelected;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final theme = Theme.of(context);
    final colorScheme = theme.colorScheme;

    return LayoutBuilder(
      builder: (context, constraints) {
        if (constraints.maxWidth <= 0) {
          return const SizedBox.shrink();
        }

        final isNarrowOrLargeText =
            constraints.maxWidth < 300 || textScale > 1.25;
        final crossAxisCount = isShortBook ? 2 : (isNarrowOrLargeText ? 3 : 4);
        final childAspectRatio = isShortBook ? 2.1 : 1.32;
        final isChinese = Localizations.localeOf(context).languageCode
            .startsWith('zh');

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
              selected: chapter == currentChapter,
              variant: AppButtonVariant.tonal,
              shape: AppButtonShape.stadium,
              minHeight: isShortBook ? 54 : 52,
              padding: EdgeInsets.zero,
              backgroundColor: colorScheme.tintedCardColor,
              foregroundColor: colorScheme.onSurface,
              textStyle: theme.textTheme.titleMedium?.copyWith(
                fontWeight: FontWeight.w800,
              ),
              onPressed: () => onChapterSelected(chapter),
            );
          },
        );
      },
    );
  }
}
