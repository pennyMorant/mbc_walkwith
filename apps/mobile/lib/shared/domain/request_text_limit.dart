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
  ///
  /// zod trims with JavaScript's `String.prototype.trim`, which keeps U+0085
  /// (next line) that Dart's [String.trim] removes; the two agree on every
  /// other code unit. A caller that sends Dart-trimmed text can only be
  /// counted longer here, never shorter, so the App never sends text the
  /// backend refuses as too long.
  bool fits(String? text) => _zodTrimmedLength(text ?? '') <= max;

  /// Throws [RequestTextTooLong] unless [text] [fits].
  void check(String? text) {
    if (!fits(text)) {
      throw RequestTextTooLong(max);
    }
  }
}

/// The length of [text] without the code units JavaScript's `trim` removes
/// at either end: ECMAScript's WhiteSpace (tab, vertical tab, form feed,
/// U+FEFF and the space separators) and LineTerminator (LF, CR, U+2028,
/// U+2029).
int _zodTrimmedLength(String text) {
  var start = 0;
  var end = text.length;
  while (start < end && _isJavaScriptWhitespace(text.codeUnitAt(start))) {
    start++;
  }
  while (end > start && _isJavaScriptWhitespace(text.codeUnitAt(end - 1))) {
    end--;
  }
  return end - start;
}

bool _isJavaScriptWhitespace(int unit) =>
    (unit >= 0x09 && unit <= 0x0D) ||
    unit == 0x20 ||
    unit == 0xA0 ||
    unit == 0x1680 ||
    (unit >= 0x2000 && unit <= 0x200A) ||
    unit == 0x2028 ||
    unit == 0x2029 ||
    unit == 0x202F ||
    unit == 0x205F ||
    unit == 0x3000 ||
    unit == 0xFEFF;

/// A form text longer than its [RequestTextLimit]; nothing was sent.
class RequestTextTooLong implements Exception {
  const RequestTextTooLong(this.max);

  final int max;

  @override
  String toString() => 'RequestTextTooLong(max: $max)';
}
