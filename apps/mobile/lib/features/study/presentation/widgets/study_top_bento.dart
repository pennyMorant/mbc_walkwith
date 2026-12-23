import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../l10n/app_localizations.dart';
import '../../../../shared/widgets/app_skeleton.dart';
import '../../../../shared/widgets/md3_expressive.dart';
import '../../application/reading_plan_progress.dart';
import '../../data/study_repository.dart';
import '../../domain/bible_translation.dart';
import '../../domain/reading_plan.dart';
import '../bible_book_display.dart';
import 'study_continue_hero_cell.dart';
import 'study_quick_tile.dart';

class StudyTopBento extends ConsumerWidget {
  const StudyTopBento({
    super.key,
    required this.translation,
    required this.progressAsync,
    required this.activePlansAsync,
    required this.onOpenReader,
    required this.onOpenSearch,
    required this.onOpenReadingPlans,
  });

  final BibleTranslation translation;
  final AsyncValue<ReadingProgressEntry> progressAsync;
  final AsyncValue<List<ReadingPlanAssignment>> activePlansAsync;
  final void Function(String bookId, int chapter, {bool restoreScrollOffset})
  onOpenReader;
  final VoidCallback onOpenSearch;
  final VoidCallback onOpenReadingPlans;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context)!;
    final theme = Theme.of(context);
    final colorScheme = theme.colorScheme;
    final topRadius = Md3ExpressiveTokens.segmentedRadius(0, 2);
    final activePlans =
        activePlansAsync.value ?? const <ReadingPlanAssignment>[];
    final leadPlan = activePlans.isNotEmpty ? activePlans.first : null;
    final leadProgress = leadPlan == null
        ? 0.0
        : ref.watch(readingPlanProgressProvider(leadPlan)).fraction;
    final leadPercent = (leadProgress * 100).round();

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
                child: StudyQuickTile(
                  borderRadius: Md3ExpressiveTokens.bentoCellRadius(
                    isTop: false,
                    isBottom: true,
                    isLeft: false,
                    isRight: true,
                  ),
                  icon: Icons.event_note_outlined,
                  badgeBg: colorScheme.tertiaryContainer,
                  badgeFg: colorScheme.onTertiaryContainer,
                  badgeShape: Md3ExpressiveBadgeShape.leaf,
                  title: l10n.mineReadingPlansTitle,
                  subtitle: leadPlan != null
                      ? leadPlan.planTitle
                      : l10n.readingPlanBrowseAction,
                  trailingBadge: leadPlan != null ? '$leadPercent%' : null,
                  progress: leadPlan != null ? leadProgress : null,
                  onTap: onOpenReadingPlans,
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

String _progressSubtitle(
  AppLocalizations l10n,
  ReadingProgressEntry progress, {
  required bool useEnglishNames,
}) {
  final bookName = bibleBookDisplayName(
    progress.book,
    useEnglishNames: useEnglishNames,
  );
  final verseNumber = progress.verseId?.split('.').last;
  if (verseNumber == null || verseNumber.isEmpty) {
    return l10n.continueReadingChapterSubtitle(bookName, progress.chapter);
  }

  return l10n.continueReadingVerseSubtitle(
    progress.chapter,
    verseNumber,
    bookName,
  );
}
