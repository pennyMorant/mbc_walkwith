import 'package:flutter/material.dart';

import '../../../../l10n/app_localizations.dart';
import '../../../../shared/widgets/app_chip.dart';

/// Book name and chapter count at the top of the chapter picker.
class ChapterGridHeader extends StatelessWidget {
  const ChapterGridHeader({
    super.key,
    required this.bookName,
    required this.bookChapterCount,
    required this.textScale,
  });

  final String bookName;
  final int bookChapterCount;
  final double textScale;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final theme = Theme.of(context);

    return LayoutBuilder(
      builder: (context, constraints) {
        final stackHeader = constraints.maxWidth < 300 || textScale > 1.15;
        final title = Text(
          bookName,
          maxLines: 2,
          overflow: TextOverflow.ellipsis,
          style: theme.textTheme.headlineSmall?.copyWith(
            fontWeight: FontWeight.w800,
          ),
        );
        final chapterCount = AppChip(
          label: l10n.bibleChapterCountLabel(bookChapterCount),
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
    );
  }
}
