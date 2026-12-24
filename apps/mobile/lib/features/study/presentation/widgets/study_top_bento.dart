import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../l10n/app_localizations.dart';
import '../../../../shared/widgets/app_skeleton.dart';
import '../../../../shared/widgets/md3_expressive.dart';
import '../../../bible/domain/bible_translation.dart';
import '../../../bible/domain/reading_progress_entry.dart';
import '../../../bible/presentation/bible_book_display.dart';
import 'study_continue_hero_cell.dart';
import 'study_quick_tile.dart';
import 'study_reading_plan_tile.dart';

class StudyTopBento extends StatelessWidget {
  const StudyTopBento({
    super.key,
    required this.translation,
    required this.progressAsync,
    required this.onOpenReader,
    required this.onOpenSearch,
    required this.onOpenReadingPlans,
  });

  final BibleTranslation translation;
  final AsyncValue<ReadingProgressEntry> progressAsync;

  /// Opens the reader at [verse], else where the chapter was scrolled to
  /// when `restoreScrollOffset` is set.
  final void Function(
    String bookId,
    int chapter, {
    bool restoreScrollOffset,
    int? verse,
  })
  onOpenReader;
  final VoidCallback onOpenSearch;
  final VoidCallback onOpenReadingPlans;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final theme = Theme.of(context);
    final colorScheme = theme.colorScheme;
    final topRadius = Md3ExpressiveTokens.segmentedRadius(0, 2);

    final heroWidget = progressAsync.maybeWhen(
      loading: () => AppSkeletonGroup(
        child: Material(
          color: colorScheme.primaryContainer.withValues(alpha: 0.72),
          borderRadius: topRadius,
          child: const Padding(
            padding: EdgeInsets.fromLTRB(16, 15, 14, 15),
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      AppSkeletonBox(width: 72, height: 12, borderRadius: 6),
                      SizedBox(height: 8),
                      AppSkeletonBox(width: 132, height: 22, borderRadius: 8),
                      SizedBox(height: 6),
                      AppSkeletonBox(width: 156, height: 14, borderRadius: 6),
                    ],
                  ),
                ),
                SizedBox(width: 12),
                AppSkeletonBox(width: 76, height: 40, borderRadius: 999),
              ],
            ),
          ),
        ),
      ),
      data: (progress) => StudyContinueHeroCell(
        key: const ValueKey('study-continue-reading'),
        borderRadius: topRadius,
        title: l10n.bibleChapterReference(
          bibleBookDisplayName(
            progress.book,
            useEnglishNames: translation.usesEnglishNames,
          ),
          progress.chapter,
        ),
        subtitle: _progressSubtitle(
          l10n,
          progress,
          useEnglishNames: translation.usesEnglishNames,
        ),
        actionLabel: l10n.continueReadingAction,
        onTap: () => onOpenReader(
          progress.book.id,
          progress.chapter,
          restoreScrollOffset: true,
          // The verse the card names.
          verse: progress.verseNumber,
        ),
      ),
      orElse: () => StudyContinueHeroCell(
        borderRadius: topRadius,
        title: l10n.defaultContinueReadingTitle,
        subtitle: l10n.defaultContinueReadingSubtitle,
        actionLabel: l10n.continueReadingAction,
        onTap: () => onOpenReader('rom', 8, restoreScrollOffset: true),
      ),
    );

    return Column(
      children: [
        heroWidget,
        const SizedBox(height: Md3ExpressiveTokens.seamGap),
        IntrinsicHeight(
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Expanded(
                child: StudyQuickTile(
                  borderRadius: Md3ExpressiveTokens.bentoCellRadius(
                    isTop: false,
                    isBottom: true,
                    isLeft: true,
                    isRight: false,
                  ),
                  icon: Icons.search_rounded,
                  badgeBg: colorScheme.secondaryContainer,
                  badgeFg: colorScheme.onSecondaryContainer,
                  badgeShape: Md3ExpressiveBadgeShape.squircle,
                  title: l10n.bibleSearchTooltip,
                  subtitle: l10n.bibleSearchHint,
                  onTap: onOpenSearch,
                ),
              ),
              const SizedBox(width: Md3ExpressiveTokens.seamGap),
              Expanded(
                child: StudyReadingPlanTile(
                  borderRadius: Md3ExpressiveTokens.bentoCellRadius(
                    isTop: false,
                    isBottom: true,
                    isLeft: false,
                    isRight: true,
                  ),
                  onOpenReadingPlans: onOpenReadingPlans,
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

/// The verse the member stopped at; none when only the chapter is known, as
/// the card's title already names it.
String? _progressSubtitle(
  AppLocalizations l10n,
  ReadingProgressEntry progress, {
  required bool useEnglishNames,
}) {
  final bookName = bibleBookDisplayName(
    progress.book,
    useEnglishNames: useEnglishNames,
  );
  final verseNumber = progress.verseNumber;
  if (verseNumber == null) {
    return null;
  }

  return l10n.continueReadingVerseSubtitle(
    progress.chapter,
    '$verseNumber',
    bookName,
  );
}
