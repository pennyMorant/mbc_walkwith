/// The answer of `/member/ai/study` as the App shows it: the Markdown and the
/// safety notice of the task it asked for.
///
/// The response also names the provider, model, token usage and latency.
/// The App shows none of them, so it does not read them: a provider or model
/// the backend adds later must not break every answer.
class MemberAiStudyResponse {
  const MemberAiStudyResponse({
    required this.task,
    required this.markdown,
    required this.safetyNotice,
  });

  final String task;
  final String markdown;
  final String safetyNotice;

  /// Throws [FormatException] when the envelope, the task, the Markdown or
  /// the safety notice break the contract.
  factory MemberAiStudyResponse.fromEnvelope(
    Map<String, Object?> envelope, {
    required String expectedTask,
  }) {
    final data = _requiredMap(envelope, 'data');
    final task = _requiredString(data, 'task');
    if (task != expectedTask) {
      throw FormatException(
        'AI response task $task does not match $expectedTask.',
      );
    }
    return MemberAiStudyResponse(
      task: task,
      markdown: _requiredString(data, 'markdown'),
      safetyNotice: _requiredString(data, 'safetyNotice'),
    );
  }
}

Map<String, Object?> _requiredMap(Map<String, Object?> json, String key) {
  final value = json[key];
  if (value is! Map<String, Object?>) {
    throw FormatException('$key must be an object.');
  }
  return value;
}

String _requiredString(Map<String, Object?> json, String key) {
  final value = json[key];
  if (value is! String || value.trim().isEmpty) {
    throw FormatException('$key must be a non-empty string.');
  }
  return value.trim();
}
