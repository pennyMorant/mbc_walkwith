import '../../domain/sermon_discussion_guide.dart';
import 'sermon_discussion_json_reader.dart';
import 'sermon_discussion_wire.dart';

class SermonDiscussionGuideDto {
  const SermonDiscussionGuideDto({
    required this.id,
    required this.sermonId,
    required this.title,
    required this.summary,
    required this.status,
    required this.audienceType,
    required this.audienceId,
    required this.questions,
    required this.actionSteps,
    required this.prayerPrompts,
    required this.publishedAt,
    required this.createdAt,
    required this.updatedAt,
  });

  /// Reads the public projection: the contract allows every status and
  /// audience, but this endpoint must only return published public guides.
  factory SermonDiscussionGuideDto.fromJson(Map<String, Object?> json) {
    final status = sermonDiscussionGuideStatusWire.read(json, 'status');
    if (status != SermonDiscussionGuideStatus.published) {
      throw const FormatException('status must be published.');
    }
    final audienceType = sermonDiscussionAudienceTypeWire.read(
      json,
      'audienceType',
    );
    if (audienceType != SermonDiscussionAudienceType.public) {
      throw const FormatException('audienceType must be public.');
    }
    return SermonDiscussionGuideDto(
      id: sermonDiscussionString(json, 'id'),
      sermonId: sermonDiscussionString(json, 'sermonId'),
      title: sermonDiscussionString(json, 'title'),
      summary: sermonDiscussionString(json, 'summary', allowEmpty: true),
      status: status,
      audienceType: audienceType,
      audienceId: sermonDiscussionNull(json, 'audienceId'),
      questions: sermonDiscussionMappedList(
        json,
        'questions',
        SermonDiscussionQuestionDto.fromJson,
        maxItems: 50,
        idOf: (question) => question.id,
      ),
      actionSteps: sermonDiscussionMappedList(
        json,
        'actionSteps',
        SermonDiscussionActionStepDto.fromJson,
        maxItems: 50,
        idOf: (step) => step.id,
      ),
      prayerPrompts: sermonDiscussionStringList(
        json,
        'prayerPrompts',
        requireNonEmptyItems: true,
        maxItems: 50,
      ),
      publishedAt: sermonDiscussionNullableDateTime(json, 'publishedAt'),
      createdAt: sermonDiscussionDateTime(json, 'createdAt'),
      updatedAt: sermonDiscussionDateTime(json, 'updatedAt'),
    );
  }

  final String id;
  final String sermonId;
  final String title;
  final String summary;
  final SermonDiscussionGuideStatus status;
  final SermonDiscussionAudienceType audienceType;
  final String? audienceId;
  final List<SermonDiscussionQuestionDto> questions;
  final List<SermonDiscussionActionStepDto> actionSteps;
  final List<String> prayerPrompts;
  final DateTime? publishedAt;
  final DateTime createdAt;
  final DateTime updatedAt;

  SermonDiscussionGuide toDomain() {
    return SermonDiscussionGuide(
      id: id,
      sermonId: sermonId,
      title: title,
      summary: summary,
      status: status,
      audienceType: audienceType,
      audienceId: audienceId,
      questions: questions.map((question) => question.toDomain()).toList(),
      actionSteps: actionSteps.map((step) => step.toDomain()).toList(),
      prayerPrompts: prayerPrompts,
      publishedAt: publishedAt,
      createdAt: createdAt,
      updatedAt: updatedAt,
    );
  }
}

class SermonDiscussionQuestionDto {
  const SermonDiscussionQuestionDto({
    required this.id,
    required this.type,
    required this.prompt,
    required this.sort,
    required this.startSeconds,
  });

  factory SermonDiscussionQuestionDto.fromJson(Map<String, Object?> json) {
    return SermonDiscussionQuestionDto(
      id: sermonDiscussionString(json, 'id'),
      type: sermonDiscussionQuestionTypeWire.read(json, 'type'),
      prompt: sermonDiscussionString(json, 'prompt'),
      sort: sermonDiscussionInt(json, 'sort'),
      startSeconds: sermonDiscussionNullableInt(
        json,
        'startSeconds',
        nonNegative: true,
      ),
    );
  }

  final String id;
  final SermonDiscussionQuestionType type;
  final String prompt;
  final int sort;
  final int? startSeconds;

  SermonDiscussionQuestion toDomain() {
    return SermonDiscussionQuestion(
      id: id,
      type: type,
      prompt: prompt,
      sort: sort,
      startSeconds: startSeconds,
    );
  }
}

class SermonDiscussionActionStepDto {
  const SermonDiscussionActionStepDto({
    required this.id,
    required this.title,
    required this.description,
    required this.sort,
  });

  factory SermonDiscussionActionStepDto.fromJson(Map<String, Object?> json) {
    return SermonDiscussionActionStepDto(
      id: sermonDiscussionString(json, 'id'),
      title: sermonDiscussionString(json, 'title'),
      description: sermonDiscussionString(
        json,
        'description',
        allowEmpty: true,
      ),
      sort: sermonDiscussionInt(json, 'sort'),
    );
  }

  final String id;
  final String title;
  final String description;
  final int sort;

  SermonDiscussionActionStep toDomain() {
    return SermonDiscussionActionStep(
      id: id,
      title: title,
      description: description,
      sort: sort,
    );
  }
}

class SermonDiscussionResponseDto {
  const SermonDiscussionResponseDto({
    required this.id,
    required this.guideId,
    required this.questionId,
    required this.userType,
    required this.userId,
    required this.status,
    required this.content,
    required this.createdAt,
    required this.updatedAt,
  });

  factory SermonDiscussionResponseDto.fromJson(Map<String, Object?> json) {
    return SermonDiscussionResponseDto(
      id: sermonDiscussionString(json, 'id'),
      guideId: sermonDiscussionString(json, 'guideId'),
      questionId: sermonDiscussionNullableString(json, 'questionId'),
      userType: sermonDiscussionUserTypeWire.read(json, 'userType'),
      userId: sermonDiscussionString(json, 'userId'),
      status: sermonDiscussionResponseStatusWire.read(json, 'status'),
      content: sermonDiscussionString(json, 'content'),
      createdAt: sermonDiscussionDateTime(json, 'createdAt'),
      updatedAt: sermonDiscussionDateTime(json, 'updatedAt'),
    );
  }

  final String id;
  final String guideId;
  final String? questionId;
  final SermonDiscussionUserType userType;
  final String userId;
  final SermonDiscussionResponseStatus status;
  final String content;
  final DateTime createdAt;
  final DateTime updatedAt;

  SermonDiscussionResponse toDomain() {
    return SermonDiscussionResponse(
      id: id,
      guideId: guideId,
      questionId: questionId,
      userType: userType,
      userId: userId,
      status: status,
      content: content,
      createdAt: createdAt,
      updatedAt: updatedAt,
    );
  }
}
