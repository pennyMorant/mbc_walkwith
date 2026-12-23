import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/features/sermons/data/dto/sermon_discussion_guide_dto.dart';
import 'package:mbc_walkwith/features/sermons/data/dto/sermon_discussion_wire.dart';
import 'package:mbc_walkwith/features/sermons/domain/sermon_discussion_guide.dart';

import 'wire_enum_checks.dart';

void main() {
  test('wires match the sermon discussion contract', () {
    expectWireContract(sermonDiscussionGuideStatusWire, const {
      'draft': SermonDiscussionGuideStatus.draft,
      'review': SermonDiscussionGuideStatus.review,
      'published': SermonDiscussionGuideStatus.published,
      'archived': SermonDiscussionGuideStatus.archived,
    });
    expectWireContract(sermonDiscussionAudienceTypeWire, const {
      'public': SermonDiscussionAudienceType.public,
      'group': SermonDiscussionAudienceType.group,
      'course': SermonDiscussionAudienceType.course,
      'discipleship': SermonDiscussionAudienceType.discipleship,
    });
    expectWireContract(sermonDiscussionUserTypeWire, const {
      'member': SermonDiscussionUserType.member,
      'external': SermonDiscussionUserType.external,
    });
  });

  test('public guide reads only published public guides', () {
    final guide = SermonDiscussionGuideDto.fromJson(_guideJson).toDomain();
    expect(guide.status, SermonDiscussionGuideStatus.published);
    expect(guide.audienceType, SermonDiscussionAudienceType.public);

    for (final status in ['draft', 'review', 'archived']) {
      expect(
        () => SermonDiscussionGuideDto.fromJson({
          ..._guideJson,
          'status': status,
        }),
        throwsFormatException,
        reason: status,
      );
    }
    for (final audience in ['group', 'course', 'discipleship']) {
      expect(
        () => SermonDiscussionGuideDto.fromJson({
          ..._guideJson,
          'audienceType': audience,
        }),
        throwsFormatException,
        reason: audience,
      );
    }
    expectRejectsInvalidWireValues(
      (value) =>
          SermonDiscussionGuideDto.fromJson({..._guideJson, 'status': value}),
    );
    expectRejectsInvalidWireValues(
      (value) => SermonDiscussionGuideDto.fromJson({
        ..._guideJson,
        'audienceType': value,
      }),
    );
  });

  test('maps every question type in the contract', () {
    const types = {
      'observation': SermonDiscussionQuestionType.observation,
      'interpretation': SermonDiscussionQuestionType.interpretation,
      'application': SermonDiscussionQuestionType.application,
      'prayer': SermonDiscussionQuestionType.prayer,
      'action': SermonDiscussionQuestionType.action,
    };
    expectWireContract(sermonDiscussionQuestionTypeWire, types);

    for (final entry in types.entries) {
      final question = SermonDiscussionQuestionDto.fromJson({
        ..._questionJson,
        'type': entry.key,
      }).toDomain();
      expect(question.type, entry.value);
    }
    expectRejectsInvalidWireValues(
      (value) => SermonDiscussionQuestionDto.fromJson({
        ..._questionJson,
        'type': value,
      }),
    );
  });

  test('maps every response status and user type in the contract', () {
    const statuses = {
      'private': SermonDiscussionResponseStatus.private,
      'shared_with_group': SermonDiscussionResponseStatus.sharedWithGroup,
      'hidden': SermonDiscussionResponseStatus.hidden,
      'archived': SermonDiscussionResponseStatus.archived,
    };
    expectWireContract(sermonDiscussionResponseStatusWire, statuses);

    for (final entry in statuses.entries) {
      final response = _response({'status': entry.key});
      expect(response.status, entry.value);
    }
    expect(
      _response({'userType': 'external'}).userType,
      SermonDiscussionUserType.external,
    );
    expectRejectsInvalidWireValues((value) => _response({'status': value}));
    expectRejectsInvalidWireValues((value) => _response({'userType': value}));
  });
}

SermonDiscussionResponse _response(Map<String, Object?> overrides) {
  return SermonDiscussionResponseDto.fromJson({..._responseJson, ...overrides})
      .toDomain();
}

const _questionJson = <String, Object?>{
  'id': 'q1',
  'type': 'application',
  'prompt': 'What step is clear this week?',
  'sort': 1,
  'startSeconds': null,
};

const _guideJson = <String, Object?>{
  'id': 'guide_1',
  'sermonId': 'sermon_1',
  'title': 'Synthetic guide',
  'summary': '',
  'status': 'published',
  'audienceType': 'public',
  'audienceId': null,
  'questions': [_questionJson],
  'actionSteps': <Object?>[],
  'prayerPrompts': <Object?>[],
  'publishedAt': '2026-06-01T00:00:00.000Z',
  'createdAt': '2026-06-01T00:00:00.000Z',
  'updatedAt': '2026-06-01T00:00:00.000Z',
};

const _responseJson = <String, Object?>{
  'id': 'response_1',
  'guideId': 'guide_1',
  'questionId': null,
  'userType': 'member',
  'userId': 'member-1',
  'status': 'private',
  'content': 'Synthetic response.',
  'createdAt': '2026-06-02T00:00:00.000Z',
  'updatedAt': '2026-06-02T00:00:00.000Z',
};
