import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/providers/shown_content.dart';
import '../../sermons/application/sermon_providers.dart';
import '../../sermons/domain/sermon.dart';
import '../../sermons/domain/sermon_recommendation_request.dart';
import '../application/bible_text_providers.dart';
import '../application/reader_assist_settings_provider.dart';
import '../application/study_annotation_providers.dart';
import '../data/bible_people_repository.dart';
import '../data/bible_places_repository.dart';
import '../domain/bible_book.dart';
import '../domain/bible_person.dart';
import '../domain/bible_person_matcher.dart';
import '../domain/bible_place.dart';
import '../domain/bible_place_matcher.dart';
import '../domain/bible_requests.dart';
import '../domain/bible_translation.dart';
import '../domain/bible_verse.dart';
import '../domain/reader_assist_settings.dart';
import '../domain/study_annotation.dart';

class BibleReaderChapterState {
  const BibleReaderChapterState({
    required this.translation,
    required this.bookRequest,
    required this.chapterRequest,
    required this.annotationsRequest,
    required this.book,
    required this.verses,
    required this.annotations,
    required this.recommendedSermons,
    required this.readerAssistSettings,
    required this.chapterPeople,
    required this.chapterPlaces,
    this.parallelHebrewByVerseNumber = const <int, String>{},
    this.hasHebrewVersificationMismatch = false,
  });

  final BibleTranslation translation;
  final BibleBookRequest bookRequest;
  final BibleChapterRequest chapterRequest;
  final StudyAnnotationsRequest annotationsRequest;
  final AsyncValue<BibleBook> book;
  final AsyncValue<List<BibleVerse>> verses;
  final Map<String, StudyVerseAnnotation> annotations;
  final List<Sermon> recommendedSermons;
  final ReaderAssistSettings readerAssistSettings;
  final List<BiblePerson> chapterPeople;
  final List<BiblePlace> chapterPlaces;
  final Map<int, String> parallelHebrewByVerseNumber;
  final bool hasHebrewVersificationMismatch;

  static BibleReaderChapterState watch({
    required WidgetRef ref,
    required BibleTranslation translation,
    required String bookId,
    required int chapter,
    required String? targetVerseId,
  }) {
    final bookRequest = BibleBookRequest(
      bookId: bookId,
      translationId: translation.id,
    );
    final chapterRequest = BibleChapterRequest(
      bookId: bookId,
      chapter: chapter,
      translationId: translation.id,
    );
    final annotationsRequest = StudyAnnotationsRequest(
      bookId: bookId,
      chapter: chapter,
    );
    final book = ref.watch(bibleBookProvider(bookRequest));
    final verses = ref.watch(bibleChapterVersesProvider(chapterRequest));
    final annotations = translation.isReferenceOnly
        ? const <String, StudyVerseAnnotation>{}
        : ref
              .watch(studyAnnotationsProvider(annotationsRequest))
              .maybeWhen(
                data: (value) => value,
                orElse: () => const <String, StudyVerseAnnotation>{},
              );
    // Sermons shown stay while they load again and when that fails (a new
    // App language while offline).
    final recommendedSermons =
        ref
            .watch(
              recommendedSermonsProvider(
                SermonRecommendationRequest(
                  bookId: bookId,
                  chapter: chapter,
                  verseId: targetVerseId,
                ),
              ),
            )
            .shown
            .value ??
        const <Sermon>[];
    final settings = ref.watch(readerAssistSettingsProvider);
    final people = settings.showChapterPeople && !translation.isReferenceOnly
        ? ref
              .watch(biblePeopleProvider(translation.id))
              .maybeWhen(
                data: (value) => value,
                orElse: () => const <BiblePerson>[],
              )
        : const <BiblePerson>[];
    final places = settings.showChapterPlaces && !translation.isReferenceOnly
        ? ref
              .watch(biblePlacesProvider(translation.id))
              .maybeWhen(
                data: (value) => value,
                orElse: () => const <BiblePlace>[],
              )
        : const <BiblePlace>[];

    final isOldTestament = book.maybeWhen(
      data: (value) => value.testament == BibleTestament.old,
      orElse: () => false,
    );
    final hebrewVerses =
        settings.showHebrewParallel &&
            !translation.isReferenceOnly &&
            isOldTestament
        ? ref
              .watch(
                bibleChapterVersesProvider(
                  BibleChapterRequest(
                    bookId: bookId,
                    chapter: chapter,
                    translationId: BibleTranslation.hebrewParallelId,
                  ),
                ),
              )
              .maybeWhen(
                data: (value) => value,
                orElse: () => const <BibleVerse>[],
              )
        : const <BibleVerse>[];

    final parallelHebrew = hebrewVerses.isEmpty
        ? const <int, String>{}
        : <int, String>{for (final v in hebrewVerses) v.number: v.text};
    final primaryCount = verses.maybeWhen(
      data: (value) => value.length,
      orElse: () => 0,
    );
    final hasHebrewVersificationMismatch =
        hebrewVerses.isNotEmpty &&
        primaryCount > 0 &&
        hebrewVerses.length != primaryCount;

    return BibleReaderChapterState(
      translation: translation,
      bookRequest: bookRequest,
      chapterRequest: chapterRequest,
      annotationsRequest: annotationsRequest,
      book: book,
      verses: verses,
      annotations: annotations,
      recommendedSermons: recommendedSermons,
      readerAssistSettings: settings,
      chapterPeople: settings.showChapterPeople && people.isNotEmpty
          ? verses.maybeWhen(
              data: (value) =>
                  findUniqueBiblePeopleInChapter(verses: value, people: people),
              orElse: () => const <BiblePerson>[],
            )
          : const <BiblePerson>[],
      chapterPlaces: settings.showChapterPlaces && places.isNotEmpty
          ? verses.maybeWhen(
              data: (value) =>
                  findUniqueBiblePlacesInChapter(verses: value, places: places),
              orElse: () => const <BiblePlace>[],
            )
          : const <BiblePlace>[],
      parallelHebrewByVerseNumber: parallelHebrew,
      hasHebrewVersificationMismatch: hasHebrewVersificationMismatch,
    );
  }
}
