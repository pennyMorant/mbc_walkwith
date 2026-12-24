import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../app/app_routes.dart';
import '../../../core/identity/local_account_key.dart';
import '../../../core/identity/member_scoped_value.dart';
import '../../../l10n/app_localizations.dart';
import '../../../shared/utils/session_retry.dart';
import '../../../shared/widgets/app_refresh_indicator.dart';
import '../../../shared/widgets/md3_expressive.dart';
import '../../bible/application/bible_text_providers.dart';
import '../../bible/application/study_annotation_providers.dart';
import '../../bible/domain/reading_progress_entry.dart';
import '../../shell/widgets/shell_app_bar.dart';
import '../../bible/application/current_bible_translation_provider.dart';
import '../../reading_plans/application/reading_plan_providers.dart';
import '../../bible/domain/bible_book.dart';
import '../../bible/presentation/widgets/bible_book_section.dart';
import '../../bible/presentation/widgets/chapter_grid_sheet.dart';
import '../application/study_reading_progress_provider.dart';
import 'widgets/study_loading_view.dart';
import 'widgets/study_top_bento.dart';
import '../../bible/presentation/widgets/testament_segmented_control.dart';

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
    final translationProvider = currentBibleTranslationProvider(
      Localizations.localeOf(context),
    );
    final translationAsync = ref.watch(translationProvider);
    final translation = translationAsync.value;
    if (translation == null) {
      return Scaffold(
        appBar: ShellAppBar(title: l10n.studyTitle),
        body: translationAsync.hasError
            ? _StudyLoadError(
                key: const ValueKey('study-error'),
                onRetry: () => ref.invalidate(translationProvider),
              )
            : const StudyLoadingView(key: ValueKey('study-loading')),
      );
    }
    final booksAsync = ref.watch(bibleBooksProvider(translation.id));
    // The account's own reading progress: never a previous account's while
    // it loads again after a sign-in change.
    final progressAsync = ref
        .watch(studyReadingProgressProvider(translation.id))
        .memberStateFor(ref.watch(localAccountKeyProvider));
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

            return AppRefreshIndicator(
              showsContent: true,
              adaptive: true,
              key: const ValueKey('study-content'),
              onRefresh: () => _refreshStudy(translation.id),
              child: CustomScrollView(
                physics: const AlwaysScrollableScrollPhysics(),
                slivers: [
                  SliverToBoxAdapter(
                    child: Padding(
                      padding: const EdgeInsets.fromLTRB(20, 4, 20, 14),
                      child: StudyTopBento(
                        translation: translation,
                        progressAsync: progressAsync,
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
    // Reading progress and plans wait on the session; once a failed restore
    // is restored again, they reload on their own.
    final restore = restoreSessionForRefresh(ref);
    if (restore != null) {
      return restore;
    }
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
