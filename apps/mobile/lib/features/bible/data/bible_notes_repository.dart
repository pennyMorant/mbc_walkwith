import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/api/api_client.dart';
import '../../../core/api/list_pages.dart';
import '../domain/bible_note.dart';
import 'dto/bible_verse_note_dto.dart';

final bibleNotesRepositoryProvider = Provider<BibleNotesRepository>((ref) {
  return ApiBibleNotesRepository(apiClient: ref.watch(apiClientProvider));
});

class BibleNotesIdentity {
  const BibleNotesIdentity({required this.externalUserId, this.accessToken});

  final String externalUserId;
  final String? accessToken;
}

abstract class BibleNotesRepository {
  /// Every shared note on the verse, newest first: the verse shows their
  /// count, and the reader's own note may be any of them.
  Future<List<BibleVerseNote>> listByVerse(
    String verseId, {
    required BibleNotesIdentity identity,
  });

  /// Publishes a note. [clientRequestId] names the submission
  /// (`SubmissionId`): sent again, the backend answers with the note it
  /// already made.
  Future<BibleVerseNote> create({
    required String clientRequestId,
    required String verseId,
    required String bookId,
    required int chapter,
    required int verse,
    required String content,
    required BibleNotesIdentity identity,
    String? externalDisplayName,
  });

  Future<BibleVerseNote> update({
    required String noteId,
    required String content,
    required BibleNotesIdentity identity,
    String? externalDisplayName,
  });

  Future<void> delete(String noteId, {required BibleNotesIdentity identity});
}

class ApiBibleNotesRepository implements BibleNotesRepository {
  const ApiBibleNotesRepository({required this.apiClient});

  final ApiClient apiClient;

  @override
  Future<List<BibleVerseNote>> listByVerse(
    String verseId, {
    required BibleNotesIdentity identity,
  }) async {
    return readEveryListPage(
      fetchPage: (cursor) {
        final query = Uri(
          queryParameters: {
            'verseId': verseId,
            'limit': '$everyListPageSize',
            'cursor': ?cursor,
          },
        ).query;
        return apiClient.getJsonMapWithIdentity(
          '/bible/verse-notes?$query',
          accessToken: identity.accessToken,
          externalUserId: identity.externalUserId,
        );
      },
      readItems: readBibleVerseNoteItems,
      idOf: (note) => note.id,
    );
  }

  @override
  Future<BibleVerseNote> create({
    required String clientRequestId,
    required String verseId,
    required String bookId,
    required int chapter,
    required int verse,
    required String content,
    required BibleNotesIdentity identity,
    String? externalDisplayName,
  }) async {
    final response = await apiClient.postJsonMapWithIdentity(
      '/bible/verse-notes',
      {
        'clientRequestId': clientRequestId,
        'verseId': verseId,
        'bookId': bookId,
        'chapter': chapter,
        'verse': verse,
        'content': content,
        if (externalDisplayName?.trim().isNotEmpty == true)
          'externalDisplayName': externalDisplayName!.trim(),
      },
      accessToken: identity.accessToken,
      externalUserId: identity.externalUserId,
    );
    return readBibleVerseNoteResponse(response);
  }

  @override
  Future<BibleVerseNote> update({
    required String noteId,
    required String content,
    required BibleNotesIdentity identity,
    String? externalDisplayName,
  }) async {
    final response = await apiClient.patchJsonMapWithIdentity(
      '/bible/verse-notes/$noteId',
      {
        'content': content,
        if (externalDisplayName?.trim().isNotEmpty == true)
          'externalDisplayName': externalDisplayName!.trim(),
      },
      accessToken: identity.accessToken,
      externalUserId: identity.externalUserId,
    );
    return readBibleVerseNoteResponse(response);
  }

  @override
  Future<void> delete(
    String noteId, {
    required BibleNotesIdentity identity,
  }) async {
    await apiClient.deleteJsonMapWithIdentity(
      '/bible/verse-notes/$noteId',
      accessToken: identity.accessToken,
      externalUserId: identity.externalUserId,
    );
  }
}
