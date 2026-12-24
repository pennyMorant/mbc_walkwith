import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/identity/current_identity.dart';
import '../data/bible_notes_repository.dart';
import '../domain/bible_note.dart';

/// Who is reading or writing church notes. It changes only when the member
/// signs in or out, so the verse lists load once per identity.
final bibleNotesIdentityProvider = FutureProvider<BibleNotesIdentity>((
  ref,
) async {
  final identity = await ref.watch(currentIdentityProvider.future);
  return BibleNotesIdentity(
    externalUserId: identity.externalUserId,
    accessToken: identity.accessToken,
  );
});

final bibleVerseNotesProvider = FutureProvider.autoDispose
    .family<List<BibleVerseNote>, String>((ref, verseId) async {
      final identity = await ref.watch(bibleNotesIdentityProvider.future);
      return ref
          .watch(bibleNotesRepositoryProvider)
          .listByVerse(verseId, identity: identity);
    });
