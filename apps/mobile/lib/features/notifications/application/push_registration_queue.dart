/// Runs push registration steps one at a time, in the order they were asked
/// for, so a slow upsert for an earlier session cannot land after a later
/// registration or revoke.
///
/// A failed step fails only its own caller; the next step still runs. A step
/// still waiting when its owner closes ([isOpen] is false) is skipped.
class PushRegistrationQueue {
  PushRegistrationQueue({required bool Function() isOpen}) : _isOpen = isOpen;

  final bool Function() _isOpen;
  Future<void> _last = Future<void>.value();

  Future<void> run(Future<void> Function() step) {
    final result = _last.then<void>((_) async {
      if (_isOpen()) {
        await step();
      }
    });
    _last = result.then<void>((_) {}, onError: (Object _) {});
    return result;
  }
}
