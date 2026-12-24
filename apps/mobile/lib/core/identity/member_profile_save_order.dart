import 'member_session_models.dart';

/// Orders the answers to the member's profile and language saves
/// (`PATCH /member/profile`), which both answer with the whole profile.
///
/// Two saves can be under way together (the profile form and the language
/// follow-up), and the backend may commit them in either order. It moves
/// `updatedAt` forward on every save, so the answer with the later time is
/// the newer profile and holds both changes, whatever order the answers
/// arrive in. Answers with the same time go by the order they were sent.
class MemberProfileSaveOrder {
  int _sent = 0;
  int _latestApplied = 0;

  /// Numbers a save as it is sent.
  int send() => ++_sent;

  /// Whether [saved], the answer to save number [sent], is at least as new
  /// as [shown], the profile on screen; if so it counts as applied. An
  /// older answer would bring back the fields a later save changed. A
  /// profile without a backend time (the debug member) counts as the same
  /// time.
  bool apply(MemberProfile saved, int sent, {required MemberProfile shown}) {
    final savedAt = saved.updatedAt;
    final shownAt = shown.updatedAt;
    final order = savedAt == null || shownAt == null
        ? 0
        : savedAt.compareTo(shownAt);
    if (order < 0 || (order == 0 && sent < _latestApplied)) {
      return false;
    }
    if (sent > _latestApplied) {
      _latestApplied = sent;
    }
    return true;
  }
}
