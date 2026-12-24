import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/identity/current_member.dart';
import '../../../core/settings/feature_switched_write.dart';
import '../data/prayer_repository.dart';
import '../domain/prayer_request.dart';
import 'prayer_request_providers.dart';

final prayerActionsProvider = Provider<PrayerActions>(
  (ref) => PrayerActions(ref),
);

/// Prayer requests from members and guests. Guests give a submitter name;
/// members are identified by their session.
class PrayerActions {
  const PrayerActions(this._ref);

  final Ref _ref;

  /// Sends the request as whoever uses the App when it is submitted. It
  /// waits for session restore, so a member is never sent as a guest;
  /// [submitterName] is used only for a guest. Text longer than the backend
  /// accepts throws [RequestTextTooLong] and sends nothing. A refusal because
  /// prayer is turned off refreshes the public settings
  /// ([FeatureSwitchedWrite]).
  Future<void> submit({
    required String title,
    required String body,
    required PrayerVisibility visibility,
    String? submitterName,
  }) async {
    prayerRequestTitleLimit.check(title);
    prayerRequestBodyLimit.check(body);
    final session = await _ref.read(currentMemberProvider.future);
    if (session == null) {
      prayerSubmitterNameLimit.check(submitterName);
    }
    await _ref.sendFeatureSwitchedWrite(
      () => _ref
          .read(prayerRepositoryProvider)
          .submitRequest(
            title: title,
            body: body,
            visibility: visibility,
            submitterName: session == null ? submitterName : null,
            session: session,
          ),
    );
    _ref.invalidate(publicPrayerRequestsProvider);
    _ref.invalidate(memberPrayerRequestsProvider);
  }
}
