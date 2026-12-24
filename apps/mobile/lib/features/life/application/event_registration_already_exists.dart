import '../../../core/api/api_error.dart';
import '../domain/life_post.dart';

/// A repeat registration the backend refused (`registration_already_exists`):
/// the member is already registered with another party size or note, and
/// nothing was changed. [LifePostActions] reloads the post before throwing it,
/// so [current] is the registration as the backend now holds it, or null when
/// the post is gone or the reload failed. Whether the member can still change
/// that registration decides the screen's copy; the screen takes it from here
/// and reads no provider of its own.
///
/// It is still the backend's answer, with every structured field of the
/// refusal, so it is handled and reported as an [ApiError].
class EventRegistrationAlreadyExists extends ApiError {
  EventRegistrationAlreadyExists(ApiError refusal, {required this.current})
    : super(
        message: refusal.message,
        statusCode: refusal.statusCode,
        requestId: refusal.requestId,
        code: refusal.code,
        category: refusal.category,
        sourceLayer: refusal.sourceLayer,
        recoverable: refusal.recoverable,
        retryable: refusal.retryable,
        evidence: refusal.evidence,
        nextAction: refusal.nextAction,
        details: refusal.details,
      );

  /// The backend's code for this refusal
  /// (`backend/src/modules/life/event_registration_errors.ts`).
  static const errorCode = 'registration_already_exists';

  /// The post as the action reloaded it after the refusal.
  final LifePost? current;
}
