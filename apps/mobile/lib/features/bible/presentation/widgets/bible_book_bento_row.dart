import 'package:flutter/material.dart';

import '../../../../l10n/app_localizations.dart';
import '../../../../shared/widgets/md3_expressive.dart';
import '../../domain/bible_book.dart';
import '../bible_book_display.dart';
import 'bible_active_reading_dot.dart';

class BibleBookBentoRow extends StatelessWidget {
  const BibleBookBentoRow({
    super.key,
    required this.book,
    required this.index,
    required this.totalCount,
    required this.selected,
    required this.useEnglishNames,
    required this.backgroundColor,
    required this.onTap,
  });

  final BibleBook book;
  final int index;
  final int totalCount;
  final bool selected;
  final bool useEnglishNames;
  final Color backgroundColor;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final theme = Theme.of(context);
    final colorScheme = theme.colorScheme;
    final name = bibleBookDisplayName(book, useEnglishNames: useEnglishNames);
    final rowRadius = Md3ExpressiveTokens.segmentedRadius(
      index,
      totalCount,
      outer: Md3ExpressiveTokens.compactRadius,
      inner: Md3ExpressiveTokens.innerRadius,
    );

    return Semantics(
      selected: selected,
      button: true,
      child: Material(
        color: selected ? colorScheme.primaryContainer : backgroundColor,
        borderRadius: rowRadius,
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          borderRadius: rowRadius,
          onTap: onTap,
          child: ConstrainedBox(
            constraints: const BoxConstraints(minHeight: 60),
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 16),
              child: Row(
                children: [
                  if (selected) ...[
                    BibleActiveReadingDot(color: colorScheme.primary),
                    const SizedBox(width: 10),
                  ],
                  Expanded(
                    child: Text(
                      name,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: theme.textTheme.titleMedium?.copyWith(
                        color: selected
                            ? colorScheme.onPrimaryContainer
                            : colorScheme.onSurface,
                        fontWeight: selected
                            ? FontWeight.w800
                            : FontWeight.w700,
                      ),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Text(
                    l10n.bibleChapterCountLabel(book.chapterCount),
                    style: theme.textTheme.bodyMedium?.copyWith(
                      color: selected
                          ? colorScheme.onPrimaryContainer.withValues(
                              alpha: 0.85,
                            )
                          : colorScheme.onSurfaceVariant,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  const SizedBox(width: 6),
                  Icon(
                    Icons.chevron_right_rounded,
                    size: 24,
                    color: selected
                        ? colorScheme.onPrimaryContainer
                        : colorScheme.onSurfaceVariant,
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
