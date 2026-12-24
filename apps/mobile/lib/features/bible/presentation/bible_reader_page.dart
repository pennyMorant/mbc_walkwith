import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../l10n/app_localizations.dart';
import '../../../shared/widgets/secondary_app_bar.dart';
import '../application/bible_text_providers.dart';
import '../application/current_bible_translation_provider.dart';
import '../application/bible_reading_progress_recorder.dart';
import '../application/tts/bible_reader_tts_binding.dart';
import '../application/tts/bible_reader_tts_session.dart';
import '../application/tts/bible_reader_tts_session_provider.dart';
import '../data/reader_settings_repository.dart';
import '../domain/bible_reading_source.dart';
import 'bible_book_display.dart';
import 'bible_chapter_prefetcher.dart';
import 'bible_reader_app_bar.dart';
import 'bible_reader_chapter_state.dart';
import 'bible_reader_navigation.dart';
import 'bible_reader_scroll_session.dart';
import 'bible_reader_sheet_actions.dart';
import 'widgets/bible_reader_content_view.dart';
import 'widgets/bible_reader_loading_view.dart';
import 'widgets/reader_load_error.dart';
import '../../reading_plans/presentation/reading_plan_reader_route.dart';
import '../../reading_plans/presentation/widgets/reading_plan_day_banner.dart';

class BibleReaderPage extends ConsumerStatefulWidget {
  const BibleReaderPage({
    super.key,
    required this.bookId,
    required this.chapter,
    required this.restoreScrollOffset,
    this.targetVerseId,
    this.plan,
  });

  final String bookId;
  final int chapter;
  final bool restoreScrollOffset;
  final String? targetVerseId;

  /// The reading plan day the route opened; null for personal reading.
  final ReadingPlanReaderRoute? plan;

  BibleReadingSource get readingSource => plan == null
      ? BibleReadingSource.personal
      : BibleReadingSource.readingPlan;

  @override
  ConsumerState<BibleReaderPage> createState() => _BibleReaderPageState();
}

class _BibleReaderPageState extends ConsumerState<BibleReaderPage> {
  late final BibleReaderScrollSession _scrollSession;
  late BibleReaderTtsSession _ttsSession;
  final _chapterPrefetcher = BibleChapterPrefetcher();
  double _readerScale = 1;
  String? _lastVisibleTtsVerseId;

  /// The translation the reader shows, once it is known.
  String? _translationId;

  @override
  void initState() {
    super.initState();
    // Captured once: the scroll session saves its last offset while the page
    // is being disposed, when `ref` can no longer be used.
    final readerSettings = ref.read(readerSettingsRepositoryProvider);
    _scrollSession = BibleReaderScrollSession(
      isMounted: () => mounted,
      contextProvider: () => context,
      readOffset: readerSettings.readScrollOffset,
      saveOffset: readerSettings.saveScrollOffset,
      readingSource: widget.readingSource,
    )..addListener(_handleSessionStateChanged);
    _ttsSession = ref.read(bibleReaderTtsSessionProvider);
    _ttsSession.addListener(_handleSessionStateChanged);
    _recordChapterOpened();
  }

  @override
  void didUpdateWidget(covariant BibleReaderPage oldWidget) {
    super.didUpdateWidget(oldWidget);
    _scrollSession.updateReadingSource(widget.readingSource);
    if (oldWidget.bookId != widget.bookId ||
        oldWidget.chapter != widget.chapter ||
        oldWidget.restoreScrollOffset != widget.restoreScrollOffset ||
        oldWidget.targetVerseId != widget.targetVerseId ||
        oldWidget.readingSource != widget.readingSource ||
        oldWidget.plan?.session?.dayId != widget.plan?.session?.dayId) {
      unawaited(_ttsSession.stop());
      _lastVisibleTtsVerseId = null;
      _scrollSession.resetRouteState();
      _recordChapterOpened();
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
    final translationProvider = currentBibleTranslationProvider(
      Localizations.localeOf(context),
    );
    final translationAsync = ref.watch(translationProvider);
    if (translationAsync.value == null) {
      return Scaffold(
        appBar: SecondaryAppBar(
          title: l10n.readerFallbackTitle,
          onBack: _closeReader,
        ),
        body: translationAsync.hasError
            ? ReaderLoadError(
                onRetry: () => ref.invalidate(translationProvider),
              )
            : const BibleReaderLoadingView(),
      );
    }
    final chapterState = BibleReaderChapterState.watch(
      ref: ref,
      translation: translationAsync.requireValue,
      bookId: widget.bookId,
      chapter: widget.chapter,
      targetVerseId: widget.targetVerseId,
    );
    final translation = chapterState.translation;
    _showTranslation(translation.id);
    final bookAsync = chapterState.book;
    final versesAsync = chapterState.verses;

    _scrollSession.syncScrollOffsetKey(
      translationId: translation.id,
      bookId: widget.bookId,
      chapter: widget.chapter,
    );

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
          if (widget.plan case final plan?)
            ReadingPlanDayBanner(
              title: plan.title,
              session: plan.session,
              onBackToPlan: _closeReader,
              onNextReference: _navigation.openNextPlanReference,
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
                        ttsState: _ttsSession.stateFor(
                          translationId: translation.id,
                          bookId: widget.bookId,
                          chapter: widget.chapter,
                          source: widget.readingSource,
                        ),
                        readerScale: _readerScale,
                        highlightedVerseId: _scrollSession.highlightedVerseId,
                        currentTtsVerseNumber: _ttsSession.currentVerseNumber(
                          verses: verses,
                          translationId: translation.id,
                          bookId: widget.bookId,
                          chapter: widget.chapter,
                          source: widget.readingSource,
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
                          source: widget.readingSource,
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
                          source: widget.readingSource,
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
                          source: widget.readingSource,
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
                        onSermonReferenceSelected:
                            _navigation.openSermonReference,
                        onChapterSelected: _navigation.openChapter,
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

  BibleReaderNavigation get _navigation {
    return BibleReaderNavigation(
      context: context,
      bookId: widget.bookId,
      plan: widget.plan,
    );
  }

  void _closeReader() {
    unawaited(_closeReaderAfterSaving());
  }

  Future<void> _closeReaderAfterSaving() async {
    await _scrollSession.saveCurrentScrollOffset();
    if (!mounted) {
      return;
    }

    _navigation.leaveReader();
  }

  /// Personal reading moves "continue reading"; a plan day does not.
  void _recordChapterOpened() {
    unawaited(
      ref
          .read(bibleReadingProgressRecorderProvider)
          .record(
            source: widget.readingSource,
            bookId: widget.bookId,
            chapter: widget.chapter,
          ),
    );
  }

  /// A reader that opens stops reading aloud unless it reads this passage:
  /// a plan day must not keep recording the member's own reading. That
  /// takes the translation, which the first frames may still be loading.
  /// One that changes in place (the App language) only unbinds the reader.
  void _showTranslation(String translationId) {
    final opening = _translationId == null;
    _translationId = translationId;
    if (opening &&
        _ttsSession.hasActivePassage &&
        !_ttsSession.isActivePassage(
          translationId: translationId,
          bookId: widget.bookId,
          chapter: widget.chapter,
          source: widget.readingSource,
        )) {
      unawaited(_ttsSession.stop());
    }
  }

  void _handleSessionStateChanged() {
    final translationId = _translationId;
    if (!mounted) {
      return;
    }
    final verseId = translationId == null
        ? null
        : _ttsSession
              .stateFor(
                translationId: translationId,
                bookId: widget.bookId,
                chapter: widget.chapter,
                source: widget.readingSource,
              )
              .currentVerseId;
    if (verseId != null && verseId != _lastVisibleTtsVerseId) {
      _lastVisibleTtsVerseId = verseId;
      unawaited(_scrollSession.bringVerseIntoView(verseId));
    }
    setState(() {});
  }
}
