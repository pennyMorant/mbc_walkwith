import 'dart:ui';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../data/bible_book_intro_repository.dart';
import '../data/bible_people_repository.dart';
import '../data/bible_places_repository.dart';
import '../domain/bible_person.dart';
import '../domain/bible_place.dart';

/// Kept alive: public reference data, one entry per Bible translation, that
/// every reader chapter matches against. Dropping it would fetch it from the
/// API again on each visit to the reader.
final biblePeopleProvider = FutureProvider.family<List<BiblePerson>, String>((
  ref,
  translationId,
) {
  return ref.watch(biblePeopleRepositoryProvider).getPeople(translationId);
});

/// Kept alive: public reference data, one entry per Bible translation, that
/// every reader chapter matches against. Dropping it would fetch it from the
/// API again on each visit to the reader.
final biblePlacesProvider = FutureProvider.family<List<BiblePlace>, String>((
  ref,
  translationId,
) {
  return ref.watch(biblePlacesRepositoryProvider).getPlaces(translationId);
});

typedef BibleBookIntroRequest = ({String bookId, Locale locale});

/// A book's short introduction in the reader's language, or null when there
/// is none. Introductions ship with the App, so each answer is kept.
final bibleBookIntroProvider =
    FutureProvider.family<String?, BibleBookIntroRequest>((ref, request) {
      return ref
          .watch(bibleBookIntroRepositoryProvider)
          .loadIntro(request.bookId, request.locale);
    });
