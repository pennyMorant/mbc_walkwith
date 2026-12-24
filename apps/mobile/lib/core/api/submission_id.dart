import 'dart:math';

/// The `clientRequestId` of one form's submission: a random UUID v4 the
/// backend stores with what the submission created. The same submission
/// sent again, a retry after a timeout or no answer, gets that back instead
/// of creating it twice; the same id with other details is refused with
/// `idempotency_conflict` ([ApiError.isSubmissionConflict]). See
/// `docs/api_standards.md` (Idempotency).
///
/// A form holds one from when it opens, so a form opened again starts a new
/// submission. Its feature action sends [value] and calls [next] once the
/// backend accepted the submission; a failed send keeps the id for the
/// retry.
class SubmissionId {
  SubmissionId() : _value = _randomUuidV4();

  String _value;

  String get value => _value;

  /// Starts the form's next submission, after the backend accepted this one.
  void next() {
    _value = _randomUuidV4();
  }
}

final _random = Random.secure();

String _randomUuidV4() {
  final bytes = List<int>.generate(16, (_) => _random.nextInt(256));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  final hex = [for (final byte in bytes) byte.toRadixString(16).padLeft(2, '0')]
      .join();
  return '${hex.substring(0, 8)}-${hex.substring(8, 12)}-'
      '${hex.substring(12, 16)}-${hex.substring(16, 20)}-${hex.substring(20)}';
}
