/// The longest text a request schema accepts for one field:
/// `z.string().trim().max(max)` in `packages/api_contracts`. Each constant
/// is listed with its schema field in
/// `tools/scripts/check_mobile_contract_limits.mjs`, which `bun run check`
/// runs; an unlisted one fails it.
///
/// zod counts the trimmed text in UTF-16 code units, which is Dart's
/// `String.length`. A text field's `maxLength` counts characters instead, so
/// text with emoji (two or more code units each) fits the field and the
/// backend still refuses it: actions [check] their text before sending.
class RequestTextLimit {
  const RequestTextLimit(this.max);

  final int max;

  /// Whether [text], trimmed as zod trims it, is at most [max] long. No text
  /// always fits.
  bool fits(String? text) => (text?.trim().length ?? 0) <= max;

  /// Throws [RequestTextTooLong] unless [text] [fits].
  void check(String? text) {
    if (!fits(text)) {
      throw RequestTextTooLong(max);
    }
  }
}

/// A form text longer than its [RequestTextLimit]; nothing was sent.
class RequestTextTooLong implements Exception {
  const RequestTextTooLong(this.max);

  final int max;

  @override
  String toString() => 'RequestTextTooLong(max: $max)';
}
