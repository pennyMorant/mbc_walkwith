import 'life_post.dart';

/// The party size on a post's registration form and whether the member
/// picked it. The form only sends a party the member picked or the starting
/// party they left as it was ([LifePost.registrationFormPartySize]), never
/// one the App put in place of their pick.
class EventRegistrationPartyChoice {
  /// The form's starting party for [post], not touched by the member.
  EventRegistrationPartyChoice.startingFor(LifePost post)
    : size = post.registrationFormPartySize,
      picked = false;

  /// A party size the member picked.
  const EventRegistrationPartyChoice.picked(int this.size) : picked = true;

  const EventRegistrationPartyChoice._pickAgain() : size = null, picked = true;

  /// The party the form sends; null while there is none to send.
  final int? size;

  /// Whether the member picked [size] rather than leaving the starting party.
  final bool picked;

  /// The member's pick no longer fits the event, so they pick again.
  bool get mustPickAgain => picked && size == null;

  /// The choice once [post] reloads with other spots or another maximum.
  /// A form the member has not touched follows the starting party, so a new
  /// registration's 1 or a saved party can be sent again once it fits. A
  /// pick stays while the backend accepts it; otherwise it is dropped, not
  /// cut down or replaced, and Register or Save waits for a new pick.
  EventRegistrationPartyChoice keptFor(LifePost post) {
    if (!picked) {
      return EventRegistrationPartyChoice.startingFor(post);
    }
    final size = this.size;
    return size != null && post.registrationAcceptsPartySize(size)
        ? this
        : const EventRegistrationPartyChoice._pickAgain();
  }
}
