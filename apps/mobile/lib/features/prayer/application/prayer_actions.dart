import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/api/api_error.dart';
import '../../../core/api/submission_id.dart';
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
  ///
  /// [submission] is the form's: a retry of a failed or unanswered send
  /// sends its id again, so the backend makes the request once, and a sent
  /// request moves it to the form's next submission. A refusal that asks to
  /// refresh ([ApiError.asksToRefresh], such as the id already sent with
  /// other details, [ApiError.isSubmissionConflict]) reads the prayer lists
  /// again; the error is rethrown for the form.
  Future<void> submit({
    required SubmissionId submission,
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
    try {
      await _ref.sendFeatureSwitchedWrite(
        () => _ref
            .read(prayerRepositoryProvider)
            .submitRequest(
              clientRequestId: submission.value,
              title: title,
              body: body,
              visibility: visibility,
              submitterName: session == null ? submitterName : null,
              session: session,
            ),
      );
    } on ApiError catch (error) {
      if (error.asksToRefresh) {
        _refreshRequests();
      }
      rethrow;
    }
    submission.next();
    _refreshRequests();
  }

  void _refreshRequests() {
    _ref.invalidate(publicPrayerFeedProvider);
    _ref.invalidate(sharedPrayerFeedProvider);
    _ref.invalidate(memberPrayerRequestsProvider);
  }
}
