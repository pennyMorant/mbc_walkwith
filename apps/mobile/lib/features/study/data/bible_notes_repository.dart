import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/api/api_client.dart';
import '../../../core/identity/external_user_identity_repository.dart';
import '../../../features/member_auth/data/member_session_repository.dart';
import 'dto/bible_verse_note_dto.dart';
import '../domain/bible_note.dart';

final bibleNotesRepositoryProvider = Provider<BibleNotesRepository>((ref) {
  return ApiBibleNotesRepository(apiClient: ref.watch(apiClientProvider));
});

/// Who is reading or writing church notes. It changes only when the member
/// signs in or out, so the verse lists load once per identity.
final bibleNotesIdentityProvider = FutureProvider<BibleNotesIdentity>((
  ref,
) async {
  final accessToken = await ref.watch(
    memberSessionProvider.selectAsync((session) => session?.accessToken),
  );
  final externalUserId = await ref.watch(externalUserIdProvider.future);
  return BibleNotesIdentity(
    externalUserId: externalUserId,
    accessToken: accessToken,
  );
});

final bibleVerseNotesProvider = FutureProvider.autoDispose
    .family<List<BibleVerseNote>, String>((ref, verseId) async {
      final identity = await ref.watch(bibleNotesIdentityProvider.future);
      return ref
          .watch(bibleNotesRepositoryProvider)
          .listByVerse(verseId, identity: identity);
    });

class BibleNotesIdentity {
  const BibleNotesIdentity({required this.externalUserId, this.accessToken});

  final String externalUserId;
  final String? accessToken;
}

abstract class BibleNotesRepository {
  Future<List<BibleVerseNote>> listByVerse(
    String verseId, {
    required BibleNotesIdentity identity,
  });

  Future<BibleVerseNote> create({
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
    final response = await apiClient.getJsonMapWithIdentity(
      '/bible/verse-notes?verseId=${Uri.encodeQueryComponent(verseId)}',
      accessToken: identity.accessToken,
      externalUserId: identity.externalUserId,
    );
    return readBibleVerseNoteItems(response);
  }

  @override
  Future<BibleVerseNote> create({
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
  }) async {
    final response = await apiClient.patchJsonMapWithIdentity(
      '/bible/verse-notes/$noteId',
      {'content': content},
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
