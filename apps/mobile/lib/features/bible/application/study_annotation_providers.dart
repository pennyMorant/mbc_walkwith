import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/identity/local_account_key.dart';
import '../data/study_repository.dart';
import '../domain/bible_requests.dart';
import '../domain/reading_progress_entry.dart';
import '../domain/study_annotation.dart';

final readingProgressProvider = FutureProvider.autoDispose
    .family<ReadingProgressEntry, String>((ref, translationId) async {
      final repository = ref.watch(studyRepositoryProvider);
      final accountKey = await ref.watch(localAccountKeyProvider.future);
      return repository.getReadingProgress(
        accountKey: accountKey,
        translationId: translationId,
      );
    });

final studyAnnotationsProvider = FutureProvider.autoDispose
    .family<Map<String, StudyVerseAnnotation>, StudyAnnotationsRequest>((
      ref,
      request,
    ) async {
      final repository = ref.watch(studyRepositoryProvider);
      final accountKey = await ref.watch(localAccountKeyProvider.future);
      return repository.getChapterAnnotations(
        accountKey: accountKey,
        bookId: request.bookId,
        chapter: request.chapter,
      );
    });
