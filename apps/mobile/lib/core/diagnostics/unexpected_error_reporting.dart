import '../api/api_error.dart';
import '../identity/current_member.dart';
import 'app_error_reporter.dart';

extension UnexpectedErrorReporting on AppErrorReporter {
  /// Reports [error] unless it is an outcome the caller already expects and
  /// shows as an ordinary failure:
  ///
  /// - an [ApiError]: the backend's answer, or a request that never reached
  ///   it;
  /// - [MemberSignInRequired]: a member-only action started by a guest, for
  ///   example after signing out with the screen open.
  ///
  /// Anything else means App code, a response parser or local storage broke,
  /// so it is reported even though the caller shows the same failure message.
  void reportUnlessExpected(
    Object error,
    StackTrace stack, {
    required String context,
  }) {
    if (error is ApiError || error is MemberSignInRequired) {
      return;
    }
    report(error, stack, context: context);
  }
}
