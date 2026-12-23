/// Turns errors into report text without member personal data.
///
/// Error messages can carry whatever the failing code held: a decoded profile,
/// a bearer token in a request dump, an email in a server message, a signed
/// download URL. Every report goes through these helpers so no reporter
/// implementation stores or sends that data.
library;

/// The description of [error] for a report, with personal data removed.
String describeErrorForReport(Object error) {
  // A FormatException's toString() repeats its whole source, which for a
  // failed jsonDecode is the payload itself (for example profile JSON).
  final text = error is FormatException
      ? 'FormatException: ${error.message}'
      : _safeToString(error);
  return redactForReport(text);
}

/// [text] with emails, tokens, secrets, URL queries and map/JSON bodies
/// replaced, cut to [maxLength] characters.
String redactForReport(String text, {int maxLength = 500}) {
  var result = text.replaceAllMapped(
    _urlQuery,
    (match) => '${match[1]}?<redacted>',
  );
  // Collapse map/JSON bodies from the inside out until none are left.
  String previous;
  do {
    previous = result;
    result = result.replaceAll(_innermostBraces, '<object>');
  } while (result != previous);
  result = result
      .replaceAll(_bearerToken, 'Bearer <redacted>')
      .replaceAll(_jwt, '<token>')
      .replaceAll(_email, '<email>')
      .replaceAllMapped(
        _secretAssignment,
        (match) => '${match[1]}${match[2]}<redacted>',
      )
      .replaceAll(_opaqueToken, '<redacted>');
  if (result.length > maxLength) {
    return '${result.substring(0, maxLength)}…';
  }
  return result;
}

/// The first [maxFrames] lines of [stack]. Frames only name code locations.
String stackForReport(StackTrace stack, {int maxFrames = 40}) {
  final lines = stack.toString().trimRight().split('\n');
  if (lines.length <= maxFrames) {
    return lines.join('\n');
  }
  return [
    ...lines.take(maxFrames),
    '<${lines.length - maxFrames} more>',
  ].join('\n');
}

String _safeToString(Object error) {
  try {
    return error.toString();
  } catch (_) {
    // A reporter must never throw; fall back to the type alone.
    return error.runtimeType.toString();
  }
}

final _urlQuery = RegExp(
  r"""([a-zA-Z][a-zA-Z0-9+.-]*://[^\s?#'"]+)\?[^\s#'"]*""",
);
final _innermostBraces = RegExp(r'\{[^{}]*\}');
final _bearerToken = RegExp(r'\bBearer\s+\S+', caseSensitive: false);
final _jwt = RegExp(r'\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+(\.[A-Za-z0-9_-]*)?');
final _email = RegExp(r'[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+');
final _secretAssignment = RegExp(
  r'''([A-Za-z_]*(?:token|password|secret|authorization|api_?key))(["']?\s*[:=]\s*)("[^"]*"|'[^']*'|[^\s,;&)]+)''',
  caseSensitive: false,
);
final _opaqueToken = RegExp(r'[A-Za-z0-9_-]{40,}');
