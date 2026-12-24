/// Maps a closed domain enum to and from the string values of an API
/// contract.
///
/// Each feature declares [wireName] as an exhaustive `switch` in its data
/// layer, so a new enum member does not compile until it has a wire value.
/// [parse] and [read] accept only those values and throw a
/// [FormatException] for anything else; DTO readers let it propagate so a
/// malformed response fails visibly instead of becoming a fallback state.
class WireEnum<T extends Enum> {
  const WireEnum(this.values, this.wireName);

  final List<T> values;
  final String Function(T value) wireName;

  T parse(String value, {required String field}) {
    return tryParse(value) ??
        (throw FormatException('$field has an unsupported value.'));
  }

  /// The member of [values] whose wire name is [value], or null for any
  /// other value. Only a reader that must accept values the App does not
  /// know uses it, such as `ApiError`'s category; DTOs use [parse] and
  /// [read].
  T? tryParse(String value) {
    for (final candidate in values) {
      if (wireName(candidate) == value) {
        return candidate;
      }
    }
    return null;
  }

  /// Reads the required [key] of [json] as one of [values].
  T read(Map<String, Object?> json, String key) {
    final value = json[key];
    if (value is! String) {
      throw FormatException('$key must be a valid string.');
    }
    return parse(value, field: key);
  }

  /// Reads the optional [key] of [json]: null when it is missing or null,
  /// otherwise one of [values].
  T? readNullable(Map<String, Object?> json, String key) {
    return json[key] == null ? null : read(json, key);
  }
}
