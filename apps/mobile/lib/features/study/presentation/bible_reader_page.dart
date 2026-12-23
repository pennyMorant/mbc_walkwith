import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../app/app_routes.dart';
import '../../../core/storage/shared_preferences_provider.dart';
import '../../../features/sermons/domain/sermon.dart';
import '../../../l10n/app_localizations.dart';
import '../data/reading_plan_checkin_queue.dart';
import '../data/reading_plan_repository.dart';
import '../data/study_repository.dart';
import '../domain/bible_translation.dart';
import '../domain/reading_plan_session.dart';
import 'bible_book_display.dart';
import 'bible_chapter_prefetcher.dart';
import 'bible_reader_app_bar.dart';
import 'bible_reader_chapter_state.dart';
import 'bible_reader_scroll_session.dart';
import 'bible_reader_sheet_actions.dart';
import 'bible_reader_tts_session.dart';
import 'bible_reader_tts_session_provider.dart';
import 'widgets/bible_reader_content_view.dart';
import 'widgets/bible_reader_loading_view.dart';
import 'widgets/reader_load_error.dart';

class BibleReaderPage extends ConsumerStatefulWidget {
  const BibleReaderPage({
    super.key,
    required this.bookId,
    required this.chapter,
    required this.restoreScrollOffset,
    this.targetVerseId,
    this.recordReadingProgress = true,
    this.readingPlanTitle,
    this.readingPlanSession,
  });

  final String bookId;
  final int chapter;
  final bool restoreScrollOffset;
  final String? targetVerseId;
  final bool recordReadingProgress;
  final String? readingPlanTitle;
  final ReadingPlanSessionContext? readingPlanSession;

  @override
  ConsumerState<BibleReaderPage> createState() => _BibleReaderPageState();
}

class _BibleReaderPageState extends ConsumerState<BibleReaderPage> {
  late final BibleReaderScrollSession _scrollSession;
  late BibleReaderTtsSession _ttsSession;
  final _chapterPrefetcher = BibleChapterPrefetcher();
  double _readerScale = 1;
  String? _lastVisibleTtsVerseId;
  bool _completingPlanDay = false;
  bool _completedPlanDayLocally = false;

  @override
  void initState() {
    super.initState();
    _scrollSession = BibleReaderScrollSession(
      isMounted: () => mounted,
      contextProvider: () => context,
      readOffset: (key) => ref.read(sharedPreferencesProvider).getDouble(key),
      saveOffset: (key, offset) {
        return ref.read(sharedPreferencesProvider).setDouble(key, offset);
      },
    )..addListener(_handleSessionStateChanged);
    _ttsSession = ref.read(bibleReaderTtsSessionProvider);
    if (_ttsSession.hasActivePassage &&
        !_ttsSession.isActivePassage(
          bookId: widget.bookId,
          chapter: widget.chapter,
        )) {
      unawaited(_ttsSession.stop());
    }
    _ttsSession.addListener(_handleSessionStateChanged);
    if (widget.recordReadingProgress) {
      _recordReadingProgress();
    }
  }

  @override
  void didUpdateWidget(covariant BibleReaderPage oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.bookId != widget.bookId ||
        oldWidget.chapter != widget.chapter ||
        oldWidget.restoreScrollOffset != widget.restoreScrollOffset ||
        oldWidget.targetVerseId != widget.targetVerseId ||
        oldWidget.recordReadingProgress != widget.recordReadingProgress ||
        oldWidget.readingPlanSession?.dayId !=
            widget.readingPlanSession?.dayId) {
      unawaited(_ttsSession.stop());
      _lastVisibleTtsVerseId = null;
      _scrollSession.resetRouteState();
      if (oldWidget.readingPlanSession?.dayId !=
          widget.readingPlanSession?.dayId) {
        _completedPlanDayLocally = false;
      }
      if (widget.recordReadingProgress) {
        _recordReadingProgress();
      }
    }
  }

  @override
  void dispose() {
    _ttsSession.removeListener(_handleSessionStateChanged);
    _scrollSession.removeListener(_handleSessionStateChanged);
    _scrollSession.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final chapterState = BibleReaderChapterState.watch(
      ref: ref,
      locale: Localizations.localeOf(context),
      bookId: widget.bookId,
      chapter: widget.chapter,
      targetVerseId: widget.targetVerseId,
    );
    final translation = chapterState.translation;
    final bookAsync = chapterState.book;
    final versesAsync = chapterState.verses;

    _scrollSession.syncScrollOffsetKey(
      translationId: translation.id,
      bookId: widget.bookId,
      chapter: widget.chapter,
    );

    final isPlanSession = !widget.recordReadingProgress;
    final planBannerTitle =
        (widget.readingPlanTitle != null &&
            widget.readingPlanTitle!.trim().isNotEmpty)
        ? widget.readingPlanTitle!.trim()
        : l10n.mineReadingPlansTitle;

    final planSession = widget.readingPlanSession;
    final isPlanDayPendingCompleted =
        planSession != null &&
        planSession.assignmentId != null &&
        planSession.assignmentId!.isNotEmpty &&
        ref
            .read(readingPlanCheckinQueueProvider)
            .isDayPendingCompleted(
              planSession.assignmentId!,
              planSession.dayId,
            );
    final isPlanDayCompleted =
        _completedPlanDayLocally ||
        (planSession?.isDayCompleted ?? false) ||
        isPlanDayPendingCompleted;

    return Scaffold(
      appBar: BibleReaderAppBar(
        title: bookAsync.maybeWhen(
          data: (book) => l10n.bibleChapterReference(
            bibleBookDisplayName(
              book,
              useEnglishNames: translation.usesEnglishNames,
            ),
            widget.chapter,
          ),
          orElse: () => l10n.readerFallbackTitle,
        ),
        onBack: _closeReader,
        showChapterPeople: chapterState.chapterPeople.isNotEmpty,
        showChapterPlaces: chapterState.chapterPlaces.isNotEmpty,
        onShowChapterPeople: () =>
            _sheets.showChapterPeople(chapterState.chapterPeople),
        onShowChapterPlaces: () =>
            _sheets.showChapterPlaces(chapterState.chapterPlaces),
        onShowVersePicker: versesAsync.maybeWhen(
          data: (verses) =>
              verses.isEmpty ? null : () => _sheets.showVersePicker(verses),
          orElse: () => null,
        ),
        onShowReaderSettings: _sheets.showReaderSettings,
      ),
      body: Column(
        children: [
          if (isPlanSession)
            _ReadingPlanSessionBanner(
              title: planBannerTitle,
              session: planSession,
              isCompleted: isPlanDayCompleted,
              isCompleting: _completingPlanDay,
              onBackToPlan: _closeReader,
              onNextReference: planSession?.hasNextReference == true
                  ? _openNextPlanReference
                  : null,
              onCompleteDay:
                  !isPlanDayCompleted && (planSession?.canCompleteDay ?? false)
                  ? _completePlanDay
                  : null,
            ),
          Expanded(
            child: AnimatedSwitcher(
              duration: const Duration(milliseconds: 240),
              switchInCurve: Curves.easeOutCubic,
              switchOutCurve: Curves.easeInCubic,
              layoutBuilder: (currentChild, previousChildren) {
                return currentChild ?? const SizedBox.shrink();
              },
              child: bookAsync.when(
                loading: () => const BibleReaderLoadingView(
                  key: ValueKey('reader-book-loading'),
                ),
                error: (error, stackTrace) => ReaderLoadError(
                  key: const ValueKey('reader-book-error'),
                  onRetry: () {
                    ref.invalidate(bibleBookProvider(chapterState.bookRequest));
                    ref.invalidate(
                      bibleChapterVersesProvider(chapterState.chapterRequest),
                    );
                  },
                ),
                data: (book) {
                  return versesAsync.when(
                    loading: () => const BibleReaderLoadingView(
                      key: ValueKey('reader-verses-loading'),
                    ),
                    error: (error, stackTrace) => ReaderLoadError(
                      key: const ValueKey('reader-verses-error'),
                      onRetry: () {
                        ref.invalidate(
                          bibleChapterVersesProvider(
                            chapterState.chapterRequest,
                          ),
                        );
                      },
                    ),
                    data: (verses) {
                      _scrollSession.restoreScrollOffsetIfNeeded(
                        restoreScrollOffset: widget.restoreScrollOffset,
                        targetVerseId: widget.targetVerseId,
                      );
                      _scrollSession.scrollToTargetVerseIfNeeded(
                        targetVerseId: widget.targetVerseId,
                        verses: verses,
                      );
                      _chapterPrefetcher.prefetchAdjacent(
                        ref: ref,
                        book: book,
                        chapter: widget.chapter,
                        translationId: translation.id,
                      );

                      return BibleReaderContentView(
                        bookId: widget.bookId,
                        chapter: widget.chapter,
                        book: book,
                        translation: translation,
                        verses: verses,
                        scrollController: _scrollSession.controller,
                        recommendedSermons: chapterState.recommendedSermons,
                        annotations: chapterState.annotations,
                        ttsState: _ttsSession.state,
                        readerScale: _readerScale,
                        highlightedVerseId: _scrollSession.highlightedVerseId,
                        currentTtsVerseNumber: _ttsSession.currentVerseNumber(
                          verses: verses,
                          bookId: widget.bookId,
                          chapter: widget.chapter,
                        ),
                        parallelHebrewByVerseNumber:
                            chapterState.parallelHebrewByVerseNumber,
                        hasHebrewVersificationMismatch:
                            chapterState.hasHebrewVersificationMismatch,
                        verseKey: _scrollSession.verseKey,
                        onPlayTts: () => _ttsSession.play(
                          verses: verses,
                          translation: translation,
                          bookId: widget.bookId,
                          bookName: bibleBookDisplayName(
                            book,
                            useEnglishNames: translation.usesEnglishNames,
                          ),
                          chapter: widget.chapter,
                          firstVisibleVerseIndex: _scrollSession
                              .firstVisibleVerseIndex(verses),
                        ),
                        onPauseTts: _ttsSession.pause,
                        onStopTts: _ttsSession.stop,
                        onPreviousTts: () => _ttsSession.moveBy(
                          delta: -1,
                          verses: verses,
                          translation: translation,
                          bookId: widget.bookId,
                          bookName: bibleBookDisplayName(
                            book,
                            useEnglishNames: translation.usesEnglishNames,
                          ),
                          chapter: widget.chapter,
                        ),
                        onNextTts: () => _ttsSession.moveBy(
                          delta: 1,
                          verses: verses,
                          translation: translation,
                          bookId: widget.bookId,
                          bookName: bibleBookDisplayName(
                            book,
                            useEnglishNames: translation.usesEnglishNames,
                          ),
                          chapter: widget.chapter,
                        ),
                        onTtsRateChanged: (rate) {
                          unawaited(_ttsSession.updateRate(rate));
                        },
                        onOpenVerseTools: (verse) =>
                            _sheets.showVerseAnnotationSheet(
                              verse: verse,
                              annotationsRequest:
                                  chapterState.annotationsRequest,
                              includeLexicon:
                                  chapterState.readerAssistSettings.showLexicon,
                            ),
                        onSermonReferenceSelected: _openSermonReference,
                        onChapterSelected: _openChapter,
                      );
                    },
                  );
                },
              ),
            ),
          ),
        ],
      ),
    );
  }

  BibleReaderSheetActions get _sheets {
    return BibleReaderSheetActions(
      context: context,
      ref: ref,
      isMounted: () => mounted,
      readerScale: _readerScale,
      onReaderScaleChanged: (value) {
        setState(() {
          _readerScale = value;
        });
      },
      scrollToTargetVerse: _scrollSession.scrollToTargetVerse,
    );
  }

  void _openChapter(int chapter) {
    context.pushReplacementNamed(
      AppRouteNames.studyReader,
      pathParameters: {'bookId': widget.bookId, 'chapter': '$chapter'},
      queryParameters: {
        if (!widget.recordReadingProgress) 'source': 'plan',
        if (!widget.recordReadingProgress &&
            widget.readingPlanTitle != null &&
            widget.readingPlanTitle!.isNotEmpty)
          'planTitle': widget.readingPlanTitle!,
      },
      extra: widget.readingPlanSession,
    );
  }

  void _openSermonReference(SermonReference reference) {
    context.pushNamed(
      AppRouteNames.studyReader,
      pathParameters: {
        'bookId': reference.bookId,
        'chapter': '${reference.chapter}',
      },
      queryParameters: {'verseId': reference.verseId},
    );
  }

  void _openNextPlanReference() {
    final session = widget.readingPlanSession;
    final nextRef = session?.nextReference;
    if (session == null || nextRef == null) {
      return;
    }
    final nextSession = session.copyWith(
      currentIndex: session.safeIndex + 1,
      isDayCompleted: _completedPlanDayLocally || session.isDayCompleted,
    );
    context.pushReplacementNamed(
      AppRouteNames.studyReader,
      pathParameters: {
        'bookId': nextRef.bookId,
        'chapter': '${nextRef.chapter}',
      },
      queryParameters: {
        'verse': '${nextRef.startVerse}',
        'source': 'plan',
        if (nextSession.planTitle.isNotEmpty) 'planTitle': nextSession.planTitle,
      },
      extra: nextSession,
    );
  }

  Future<void> _completePlanDay() async {
    final session = widget.readingPlanSession;
    final assignmentId = session?.assignmentId;
    if (session == null ||
        assignmentId == null ||
        assignmentId.isEmpty ||
        _completingPlanDay) {
      return;
    }
    setState(() => _completingPlanDay = true);
    final l10n = AppLocalizations.of(context)!;
    final queue = ref.read(readingPlanCheckinQueueProvider);
    try {
      final identity = await readReadingPlanIdentityForAction(ref);
      await ref
          .read(readingPlanRepositoryProvider)
          .updateDayProgress(
            assignmentId: assignmentId,
            dayId: session.dayId,
            status: 'completed',
            identity: identity,
          );
      await queue.remove(assignmentId, session.dayId);
      invalidateReadingPlanAssignmentProviders(ref);
      if (mounted) {
        setState(() => _completedPlanDayLocally = true);
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(l10n.readingPlanDayCompletedMessage)),
        );
      }
    } catch (_) {
      await queue.enqueue(assignmentId: assignmentId, dayId: session.dayId);
      if (mounted) {
        setState(() => _completedPlanDayLocally = true);
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(l10n.readingPlanCheckinQueuedMessage)),
        );
      }
    } finally {
      if (mounted) {
        setState(() => _completingPlanDay = false);
      }
    }
  }

  void _closeReader() {
    unawaited(_closeReaderAfterSaving());
  }

  Future<void> _closeReaderAfterSaving() async {
    if (widget.recordReadingProgress) {
      await _scrollSession.saveCurrentScrollOffset();
    }
    if (!mounted) {
      return;
    }

    if (context.canPop()) {
      context.pop();
      return;
    }
    context.goNamed(AppRouteNames.study);
  }

  void _recordReadingProgress() {
    unawaited(_saveReadingProgress());
  }

  Future<void> _saveReadingProgress() async {
    try {
      await ref
          .read(studyRepositoryProvider)
          .saveReadingProgress(bookId: widget.bookId, chapter: widget.chapter);
    } catch (_) {
      // Auxiliary progress must not prevent access to local Bible text.
      return;
    }
    if (!mounted) {
      return;
    }
    for (final translation in BibleTranslation.values) {
      ref.invalidate(readingProgressProvider(translation.id));
    }
  }

  void _handleSessionStateChanged() {
    if (!mounted) {
      return;
    }
    final verseId =
        _ttsSession.isActivePassage(
          bookId: widget.bookId,
          chapter: widget.chapter,
        )
        ? _ttsSession.state.currentVerseId
        : null;
    if (verseId != null && verseId != _lastVisibleTtsVerseId) {
      _lastVisibleTtsVerseId = verseId;
      unawaited(_scrollSession.bringVerseIntoView(verseId));
    }
    setState(() {});
  }
}

class _ReadingPlanSessionBanner extends StatelessWidget {
  const _ReadingPlanSessionBanner({
    required this.title,
    required this.onBackToPlan,
    this.session,
    this.isCompleted = false,
    this.isCompleting = false,
    this.onNextReference,
    this.onCompleteDay,
  });

  final String title;
  final VoidCallback onBackToPlan;
  final ReadingPlanSessionContext? session;
  final bool isCompleted;
  final bool isCompleting;
  final VoidCallback? onNextReference;
  final VoidCallback? onCompleteDay;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final theme = Theme.of(context);
    final colorScheme = theme.colorScheme;
    final currentSession = session;
    final subtitle = currentSession != null && currentSession.hasReferences
        ? l10n.readingPlanSessionProgressLabel(
            currentSession.dayNumber,
            currentSession.safeIndex + 1,
            currentSession.references.length,
          )
        : null;

    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 4, 20, 8),
      child: Material(
        color: colorScheme.tertiaryContainer,
        borderRadius: BorderRadius.circular(20),
        clipBehavior: Clip.antiAlias,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
          child: Row(
            children: [
              InkWell(
                borderRadius: BorderRadius.circular(12),
                onTap: onBackToPlan,
                child: Padding(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 4,
                    vertical: 2,
                  ),
                  child: Icon(
                    Icons.event_note_outlined,
                    size: 18,
                    color: colorScheme.onTertiaryContainer,
                  ),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: InkWell(
                  borderRadius: BorderRadius.circular(8),
                  onTap: onBackToPlan,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(
                        title,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: theme.textTheme.labelMedium?.copyWith(
                          color: colorScheme.onTertiaryContainer,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                      if (subtitle != null)
                        Text(
                          subtitle,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: theme.textTheme.labelSmall?.copyWith(
                            color: colorScheme.onTertiaryContainer.withValues(
                              alpha: 0.82,
                            ),
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                    ],
                  ),
                ),
              ),
              const SizedBox(width: 8),
              if (onNextReference != null)
                FilledButton.tonal(
                  style: FilledButton.styleFrom(
                    visualDensity: VisualDensity.compact,
                    padding: const EdgeInsets.symmetric(horizontal: 12),
                  ),
                  onPressed: onNextReference,
                  child: Text(l10n.readingPlanNextPassageAction),
                )
              else if (isCompleted)
                Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(
                      Icons.check_circle_rounded,
                      size: 18,
                      color: colorScheme.primary,
                    ),
                    const SizedBox(width: 4),
                    Text(
                      l10n.readingPlanCompletedBadge,
                      style: theme.textTheme.labelSmall?.copyWith(
                        color: colorScheme.onTertiaryContainer,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ],
                )
              else if (onCompleteDay != null)
                FilledButton(
                  style: FilledButton.styleFrom(
                    visualDensity: VisualDensity.compact,
                    padding: const EdgeInsets.symmetric(horizontal: 12),
                  ),
                  onPressed: isCompleting ? null : onCompleteDay,
                  child: isCompleting
                      ? const SizedBox(
                          width: 14,
                          height: 14,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : Text(l10n.readingPlanCompleteTodayAction),
                )
              else
                IconButton(
                  visualDensity: VisualDensity.compact,
                  onPressed: onBackToPlan,
                  icon: Icon(
                    Icons.chevron_left_rounded,
                    size: 18,
                    color: colorScheme.onTertiaryContainer,
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}
