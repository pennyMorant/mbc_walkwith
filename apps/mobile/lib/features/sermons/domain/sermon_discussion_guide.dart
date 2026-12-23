/// `sermonDiscussionGuideStatusSchema` in `packages/api_contracts`.
enum SermonDiscussionGuideStatus { draft, review, published, archived }

/// `sermonDiscussionAudienceTypeSchema` in `packages/api_contracts`.
enum SermonDiscussionAudienceType { public, group, course, discipleship }

/// `sermonDiscussionQuestionTypeSchema` in `packages/api_contracts`.
enum SermonDiscussionQuestionType {
  observation,
  interpretation,
  application,
  prayer,
  action,
}

/// `sermonDiscussionResponseSchema.userType` in `packages/api_contracts`:
/// a signed-in member or an external (guest) identity.
enum SermonDiscussionUserType { member, external }

/// `sermonDiscussionResponseStatusSchema` in `packages/api_contracts`.
enum SermonDiscussionResponseStatus {
  private,
  sharedWithGroup,
  hidden,
  archived,
}

class SermonDiscussionGuide {
  const SermonDiscussionGuide({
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

  final String id;
  final String sermonId;
  final String title;
  final String summary;
  final SermonDiscussionGuideStatus status;
  final SermonDiscussionAudienceType audienceType;
  final String? audienceId;
  final List<SermonDiscussionQuestion> questions;
  final List<SermonDiscussionActionStep> actionSteps;
  final List<String> prayerPrompts;
  final DateTime? publishedAt;
  final DateTime? createdAt;
  final DateTime? updatedAt;
}

class SermonDiscussionQuestion {
  const SermonDiscussionQuestion({
    required this.id,
    required this.type,
    required this.prompt,
    required this.sort,
    required this.startSeconds,
  });

  final String id;
  final SermonDiscussionQuestionType type;
  final String prompt;
  final int sort;
  final int? startSeconds;
}

class SermonDiscussionActionStep {
  const SermonDiscussionActionStep({
    required this.id,
    required this.title,
    required this.description,
    required this.sort,
  });

  final String id;
  final String title;
  final String description;
  final int sort;
}

class SermonDiscussionResponse {
  const SermonDiscussionResponse({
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

  final String id;
  final String guideId;
  final String? questionId;
  final SermonDiscussionUserType userType;
  final String userId;
  final SermonDiscussionResponseStatus status;
  final String content;
  final DateTime? createdAt;
  final DateTime? updatedAt;
}
