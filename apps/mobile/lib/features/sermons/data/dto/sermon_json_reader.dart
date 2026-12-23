/// Field readers for sermon API JSON. Each one throws a [FormatException]
/// naming the sermon field when the payload does not match the contract.
library;

List<Map<String, Object?>> readSermonObjectList(
  Map<String, Object?> json,
  String key,
) {
  final value = json[key];
  if (value is! List<Object?> ||
      value.any((item) => item is! Map<String, Object?>)) {
    throw FormatException('Sermon $key must be an object list.');
  }
  return value.cast<Map<String, Object?>>();
}

String readSermonString(
  Map<String, Object?> json,
  String key, {
  bool allowEmpty = true,
}) {
  final value = json[key];
  if (value is! String || (!allowEmpty && value.trim().isEmpty)) {
    throw FormatException('Sermon $key must be a string.');
  }
  return value;
}

String? readSermonNullableString(Map<String, Object?> json, String key) {
  final value = json[key];
  if (value == null) return null;
  if (value is! String) {
    throw FormatException('Sermon $key must be null or a string.');
  }
  return value;
}

String readSermonEnum(
  Map<String, Object?> json,
  String key,
  Set<String> values,
) {
  final value = readSermonString(json, key, allowEmpty: false);
  if (!values.contains(value)) {
    throw FormatException('Sermon $key is unsupported.');
  }
  return value;
}

int readSermonNonNegativeInt(Map<String, Object?> json, String key) {
  final value = json[key];
  if (value is! int || value < 0) {
    throw FormatException('Sermon $key must be a non-negative integer.');
  }
  return value;
}

int? readSermonNullableNonNegativeInt(Map<String, Object?> json, String key) {
  final value = json[key];
  if (value == null) return null;
  return readSermonNonNegativeInt(json, key);
}

String readSermonDate(Map<String, Object?> json, String key) {
  final value = readSermonString(json, key, allowEmpty: false);
  final match = RegExp(r'^(\d{4})-(\d{2})-(\d{2})$').firstMatch(value);
  final parsed = DateTime.tryParse(value);
  if (match == null ||
      parsed == null ||
      parsed.year != int.parse(match.group(1)!) ||
      parsed.month != int.parse(match.group(2)!) ||
      parsed.day != int.parse(match.group(3)!)) {
    throw FormatException('Sermon $key must be an ISO date.');
  }
  return value;
}

DateTime readSermonDateTime(Map<String, Object?> json, String key) {
  final value = readSermonString(json, key, allowEmpty: false);
  final parsed = DateTime.tryParse(value);
  if (parsed == null) {
    throw FormatException('Sermon $key must be an ISO date-time.');
  }
  return parsed;
}

String? sermonAbsoluteUrl(Object? value, {String? apiBaseUrl}) {
  if (value is! String || value.isEmpty) {
    return null;
  }
  final uri = Uri.tryParse(value);
  if (uri == null) {
    return null;
  }
  if (uri.hasScheme) {
    return value;
  }
  final baseUri = apiBaseUrl == null ? null : Uri.tryParse(apiBaseUrl);
  return baseUri?.resolveUri(uri).toString() ?? value;
}
