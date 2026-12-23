import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../app/app_routes.dart';
import '../../../l10n/app_localizations.dart';
import '../../../shared/widgets/app_skeleton.dart';
import '../../../shared/widgets/md3_expressive.dart';
import '../../../theme/app_colors.dart';
import '../../shell/widgets/shell_app_bar.dart';
import '../data/reading_plan_repository.dart';
import '../data/study_repository.dart';
import '../domain/bible_book.dart';
import '../domain/bible_translation.dart';
import '../domain/reading_plan.dart';
import 'bible_book_display.dart';
import 'widgets/bible_book_section.dart';
import 'widgets/chapter_grid_sheet.dart';
import 'widgets/study_loading_view.dart';
import 'widgets/testament_segmented_control.dart';

class StudyTab extends ConsumerStatefulWidget {
  const StudyTab({super.key});

  @override
  ConsumerState<StudyTab> createState() => _StudyTabState();
}

class _StudyTabState extends ConsumerState<StudyTab> {
  BibleTestament _selectedTestament = BibleTestament.newTestament;
  BibleBookCategory? _expandedCategory;
  bool _hasManualCategoryToggle = false;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final translation = BibleTranslation.fromLocale(
      Localizations.localeOf(context),
    );
    final booksAsync = ref.watch(bibleBooksProvider(translation.id));
    final progressAsync = ref.watch(readingProgressProvider(translation.id));
    final activePlansAsync = ref.watch(activeReadingPlanAssignmentsProvider);
    final categories = _categoriesFor(_selectedTestament);
    final currentProgress = progressAsync.value;
    final currentBookId = currentProgress?.book.id;
    final effectiveExpandedCategory = _resolveExpandedCategory(
      categories: categories,
      currentProgress: currentProgress,
    );

    return Scaffold(
      appBar: ShellAppBar(
        title: l10n.studyTitle,
        actions: [
          Padding(
            padding: const EdgeInsets.only(right: 4),
            child: Tooltip(
              message: '${l10n.bibleTranslationLabel}: ${translation.name}',
              child: Material(
                color: Theme.of(context).colorScheme.surfaceContainerHigh,
                borderRadius: BorderRadius.circular(999),
                clipBehavior: Clip.antiAlias,
                child: InkWell(
                  borderRadius: BorderRadius.circular(999),
                  onTap: () => context.pushNamed(AppRouteNames.mineSettings),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 12,
                      vertical: 6,
                    ),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Icon(
                          Icons.translate_rounded,
                          size: 15,
                          color: Theme.of(context).colorScheme.onSurfaceVariant,
                        ),
                        const SizedBox(width: 5),
                        Text(
                          translation.abbreviation,
                          style: Theme.of(context).textTheme.labelMedium
                              ?.copyWith(
                                fontWeight: FontWeight.w800,
                                color: Theme.of(context).colorScheme.onSurface,
                              ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
      body: AnimatedSwitcher(
        duration: const Duration(milliseconds: 240),
        switchInCurve: Curves.easeOutCubic,
        switchOutCurve: Curves.easeInCubic,
        layoutBuilder: (currentChild, previousChildren) {
          return currentChild ?? const SizedBox.shrink();
        },
        child: booksAsync.when(
          loading: () => const StudyLoadingView(key: ValueKey('study-loading')),
          error: (error, stackTrace) => _StudyLoadError(
            key: const ValueKey('study-error'),
            onRetry: () => ref.invalidate(bibleBooksProvider(translation.id)),
          ),
          data: (books) {
            final visibleBooks = books
                .where((book) => book.testament == _selectedTestament)
                .toList();

            return RefreshIndicator.adaptive(
              key: const ValueKey('study-content'),
              onRefresh: () => _refreshStudy(translation.id),
              child: CustomScrollView(
                physics: const AlwaysScrollableScrollPhysics(),
                slivers: [
                  SliverToBoxAdapter(
                    child: Padding(
                      padding: const EdgeInsets.fromLTRB(20, 4, 20, 14),
                      child: _StudyTopBento(
                        translation: translation,
                        progressAsync: progressAsync,
                        activePlansAsync: activePlansAsync,
                        onOpenReader: _openReader,
                        onOpenSearch: _openSearch,
                        onOpenReadingPlans: _openReadingPlans,
                      ),
                    ),
                  ),
                  SliverPersistentHeader(
                    pinned: true,
                    delegate: Md3ExpressiveStickyHeaderDelegate(
                      height:
                          64 +
                          (MediaQuery.textScalerOf(context)
                                      .scale(1)
                                      .clamp(1.0, 1.4) -
                                  1.0) *
                              20,
                      child: Padding(
                        padding: const EdgeInsets.fromLTRB(20, 6, 20, 8),
                        child: Center(
                          child: SizedBox(
                            width: double.infinity,
                            child: TestamentSegmentedControl(
                              selected: _selectedTestament,
                              onChanged: (value) {
                                setState(() {
                                  _selectedTestament = value;
                                  _hasManualCategoryToggle = false;
                                  _expandedCategory = null;
                                });
                              },
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),
                  for (var i = 0; i < categories.length; i++)
                    BibleBookSection(
                      index: i,
                      totalCount: categories.length,
                      title: _categoryTitle(l10n, categories[i]),
                      books: visibleBooks
                          .where((book) => book.category == categories[i])
                          .toList(),
                      currentBookId: currentBookId,
                      useEnglishNames: translation.usesEnglishNames,
                      isExpanded: effectiveExpandedCategory == categories[i],
                      onToggleExpanded: () {
                        setState(() {
                          _hasManualCategoryToggle = true;
                          _expandedCategory =
                              effectiveExpandedCategory == categories[i]
                              ? null
                              : categories[i];
                        });
                      },
                      onBookSelected: (book) {
                        if (book.chapterCount <= 1) {
                          _openReader(book.id, 1);
                          return;
                        }
                        final currentChapter =
                            currentProgress != null &&
                                currentProgress.book.id == book.id
                            ? currentProgress.chapter
                            : null;
                        _showChapterPicker(
                          book,
                          useEnglishNames: translation.usesEnglishNames,
                          currentChapter: currentChapter,
                        );
                      },
                    ),
                  const SliverToBoxAdapter(child: SizedBox(height: 24)),
                ],
              ),
            );
          },
        ),
      ),
    );
  }

  BibleBookCategory? _resolveExpandedCategory({
    required List<BibleBookCategory> categories,
    required ReadingProgressEntry? currentProgress,
  }) {
    if (_hasManualCategoryToggle) {
      return _expandedCategory;
    }
    if (currentProgress != null &&
        currentProgress.book.testament == _selectedTestament &&
        categories.contains(currentProgress.book.category)) {
      return currentProgress.book.category;
    }
    return categories.isNotEmpty ? categories.first : null;
  }

  Future<void> _refreshStudy(String translationId) async {
    ref.invalidate(bibleBooksProvider(translationId));
    ref.invalidate(readingProgressProvider(translationId));
    ref.invalidate(activeReadingPlanAssignmentsProvider);
    await ref.read(bibleBooksProvider(translationId).future);
  }

  void _openSearch() {
    context.pushNamed(AppRouteNames.studySearch);
  }

  void _openReadingPlans() {
    context.pushNamed(AppRouteNames.myReadingPlans);
  }

  void _showChapterPicker(
    BibleBook book, {
    required bool useEnglishNames,
    int? currentChapter,
  }) {
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      showDragHandle: false,
      backgroundColor: Theme.of(context).colorScheme.surface,
      builder: (context) {
        return ChapterGridSheet(
          book: book,
          useEnglishNames: useEnglishNames,
          currentChapter: currentChapter,
          onChapterSelected: (chapter) {
            Navigator.of(context).pop();
            _openReader(book.id, chapter);
          },
        );
      },
    );
  }

  void _openReader(
    String bookId,
    int chapter, {
    bool restoreScrollOffset = false,
    int? verse,
  }) {
    context.pushNamed(
      AppRouteNames.studyReader,
      pathParameters: {'bookId': bookId, 'chapter': '$chapter'},
      queryParameters: {
        if (restoreScrollOffset) 'restoreScrollOffset': '1',
        if (verse != null) 'verse': '$verse',
      },
    );
  }
}

class _StudyTopBento extends StatelessWidget {
  const _StudyTopBento({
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
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final theme = Theme.of(context);
    final colorScheme = theme.colorScheme;
    final topRadius = Md3ExpressiveTokens.segmentedRadius(0, 2);
    final activePlans =
        activePlansAsync.value ?? const <ReadingPlanAssignment>[];
    final leadPlan = activePlans.isNotEmpty ? activePlans.first : null;
    final leadProgress = leadPlan != null && leadPlan.planDurationDays > 0
        ? (leadPlan.completedCount / leadPlan.planDurationDays).clamp(0.0, 1.0)
        : 0.0;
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
      data: (progress) => _ContinueHeroCell(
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
      orElse: () => _ContinueHeroCell(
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
                child: _StudyQuickTile(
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
                child: _StudyQuickTile(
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

class _ContinueHeroCell extends StatelessWidget {
  const _ContinueHeroCell({
    super.key,
    required this.borderRadius,
    required this.title,
    required this.subtitle,
    required this.actionLabel,
    required this.onTap,
  });

  final BorderRadius borderRadius;
  final String title;
  final String subtitle;
  final String actionLabel;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final theme = Theme.of(context);
    final colorScheme = theme.colorScheme;

    return Material(
      color: colorScheme.primaryContainer,
      borderRadius: borderRadius,
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        borderRadius: borderRadius,
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 15, 14, 15),
          child: Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Icon(
                          Icons.menu_book_rounded,
                          size: 14,
                          color: colorScheme.onPrimaryContainer.withValues(
                            alpha: 0.82,
                          ),
                        ),
                        const SizedBox(width: 5),
                        Flexible(
                          child: Text(
                            l10n.continueReadingTitle,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: theme.textTheme.labelSmall?.copyWith(
                              color: colorScheme.onPrimaryContainer.withValues(
                                alpha: 0.82,
                              ),
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 4),
                    Text(
                      title,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: theme.textTheme.titleLarge?.copyWith(
                        color: colorScheme.onPrimaryContainer,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      subtitle,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: theme.textTheme.bodySmall?.copyWith(
                        color: colorScheme.onPrimaryContainer.withValues(
                          alpha: 0.78,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 10),
              // Long localized action labels (for example Spanish) must not
              // squeeze the reading summary on narrow phones.
              ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 132),
                child: FilledButton(
                  onPressed: onTap,
                  style: FilledButton.styleFrom(
                    minimumSize: const Size(0, 40),
                    padding: const EdgeInsets.symmetric(horizontal: 14),
                  ),
                  child: Text(
                    actionLabel,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _StudyQuickTile extends StatelessWidget {
  const _StudyQuickTile({
    required this.borderRadius,
    required this.icon,
    required this.badgeBg,
    required this.badgeFg,
    required this.badgeShape,
    required this.title,
    required this.subtitle,
    required this.onTap,
    this.trailingBadge,
    this.progress,
  });

  final BorderRadius borderRadius;
  final IconData icon;
  final Color badgeBg;
  final Color badgeFg;
  final Md3ExpressiveBadgeShape badgeShape;
  final String title;
  final String subtitle;
  final VoidCallback onTap;
  final String? trailingBadge;
  final double? progress;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final colorScheme = theme.colorScheme;

    return Material(
      color: colorScheme.tintedCardColor,
      borderRadius: borderRadius,
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        borderRadius: borderRadius,
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(13),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Row(
                children: [
                  Md3ExpressiveIconBadge(
                    icon: icon,
                    backgroundColor: badgeBg,
                    foregroundColor: badgeFg,
                    shape: badgeShape,
                    size: 34,
                    iconSize: 18,
                  ),
                  const Spacer(),
                  if (trailingBadge != null)
                    DecoratedBox(
                      decoration: BoxDecoration(
                        color: colorScheme.primaryContainer,
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: Padding(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 8,
                          vertical: 2,
                        ),
                        child: Text(
                          trailingBadge!,
                          style: theme.textTheme.labelSmall?.copyWith(
                            color: colorScheme.onPrimaryContainer,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                      ),
                    ),
                ],
              ),
              const SizedBox(height: 10),
              Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    title,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: theme.textTheme.titleSmall?.copyWith(
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    subtitle,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: theme.textTheme.bodySmall?.copyWith(
                      color: colorScheme.onSurfaceVariant,
                    ),
                  ),
                  if (progress != null) ...[
                    const SizedBox(height: 6),
                    Md3ExpressiveProgressBar(value: progress!, height: 5),
                  ],
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

List<BibleBookCategory> _categoriesFor(BibleTestament testament) {
  return switch (testament) {
    BibleTestament.old => const [
      BibleBookCategory.law,
      BibleBookCategory.oldTestamentHistory,
      BibleBookCategory.wisdom,
      BibleBookCategory.majorProphets,
      BibleBookCategory.minorProphets,
    ],
    BibleTestament.newTestament => const [
      BibleBookCategory.gospels,
      BibleBookCategory.acts,
      BibleBookCategory.paulineLetters,
      BibleBookCategory.generalLetters,
      BibleBookCategory.apocalyptic,
    ],
  };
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

String _categoryTitle(AppLocalizations l10n, BibleBookCategory category) {
  return switch (category) {
    BibleBookCategory.law => l10n.categoryLaw,
    BibleBookCategory.oldTestamentHistory => l10n.categoryOldTestamentHistory,
    BibleBookCategory.wisdom => l10n.categoryWisdom,
    BibleBookCategory.majorProphets => l10n.categoryMajorProphets,
    BibleBookCategory.minorProphets => l10n.categoryMinorProphets,
    BibleBookCategory.gospels => l10n.categoryGospels,
    BibleBookCategory.acts => l10n.categoryActs,
    BibleBookCategory.paulineLetters => l10n.categoryPaulineLetters,
    BibleBookCategory.generalLetters => l10n.categoryGeneralLetters,
    BibleBookCategory.apocalyptic => l10n.categoryApocalyptic,
  };
}

class _StudyLoadError extends StatelessWidget {
  const _StudyLoadError({super.key, required this.onRetry});

  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;

    return Center(
      child: Padding(
        padding: const EdgeInsets.all(20),
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 400),
          child: Md3ExpressiveEmptyCard(
            icon: Icons.menu_book_outlined,
            title: l10n.studyLoadErrorTitle,
            body: l10n.studyLoadErrorBody,
            actionLabel: l10n.retryAction,
            actionIcon: Icons.refresh_rounded,
            onAction: onRetry,
          ),
        ),
      ),
    );
  }
}
