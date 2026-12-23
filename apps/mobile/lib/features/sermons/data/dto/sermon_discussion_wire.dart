import '../../../../core/api/wire_enum.dart';
import '../../domain/sermon_discussion_guide.dart';

const sermonDiscussionGuideStatusWire = WireEnum(
  SermonDiscussionGuideStatus.values,
  _guideStatusWireName,
);

String _guideStatusWireName(SermonDiscussionGuideStatus status) =>
    switch (status) {
      SermonDiscussionGuideStatus.draft => 'draft',
      SermonDiscussionGuideStatus.review => 'review',
      SermonDiscussionGuideStatus.published => 'published',
      SermonDiscussionGuideStatus.archived => 'archived',
    };

const sermonDiscussionAudienceTypeWire = WireEnum(
  SermonDiscussionAudienceType.values,
  _audienceTypeWireName,
);

String _audienceTypeWireName(SermonDiscussionAudienceType type) =>
    switch (type) {
      SermonDiscussionAudienceType.public => 'public',
      SermonDiscussionAudienceType.group => 'group',
      SermonDiscussionAudienceType.course => 'course',
      SermonDiscussionAudienceType.discipleship => 'discipleship',
    };

const sermonDiscussionQuestionTypeWire = WireEnum(
  SermonDiscussionQuestionType.values,
  _questionTypeWireName,
);

String _questionTypeWireName(SermonDiscussionQuestionType type) =>
    switch (type) {
      SermonDiscussionQuestionType.observation => 'observation',
      SermonDiscussionQuestionType.interpretation => 'interpretation',
      SermonDiscussionQuestionType.application => 'application',
      SermonDiscussionQuestionType.prayer => 'prayer',
      SermonDiscussionQuestionType.action => 'action',
    };

const sermonDiscussionUserTypeWire = WireEnum(
  SermonDiscussionUserType.values,
  _userTypeWireName,
);

String _userTypeWireName(SermonDiscussionUserType type) => switch (type) {
  SermonDiscussionUserType.member => 'member',
  SermonDiscussionUserType.external => 'external',
};

const sermonDiscussionResponseStatusWire = WireEnum(
  SermonDiscussionResponseStatus.values,
  _responseStatusWireName,
);

String _responseStatusWireName(SermonDiscussionResponseStatus status) =>
    switch (status) {
      SermonDiscussionResponseStatus.private => 'private',
      SermonDiscussionResponseStatus.sharedWithGroup => 'shared_with_group',
      SermonDiscussionResponseStatus.hidden => 'hidden',
      SermonDiscussionResponseStatus.archived => 'archived',
    };
