import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/identity/external_user_identity_repository.dart';
import 'package:mbc_walkwith/features/sermons/data/sermon_discussion_guide_repository.dart';
import 'package:mbc_walkwith/features/sermons/domain/sermon_discussion_guide.dart';
import 'package:mbc_walkwith/features/sermons/presentation/widgets/sermon_discussion_response_sheet.dart';
import 'package:mbc_walkwith/l10n/app_localizations_en.dart';

import 'life_test_fakes.dart';
import 'member_session_test_support.dart';
import 'submission_retry_support.dart';

/// A discussion response form sends one submission id while it retries, so
/// the backend saves the response once.
void main() {
  testWidgets('the form keeps its id across retries, shows a conflict in its '
      'own words, and starts a new submission when it opens again', (
    tester,
  ) async {
    final repository = _RecordingGuideRepository()
      ..failures.addAll([noAnswer, alreadySentConflict]);
    await tester.pumpWidget(
      lifeTestApp(
        overrides: [
          memberSessionOverride(null),
          externalUserIdProvider.overrideWith((ref) async => 'ext-test'),
          sermonDiscussionGuideRepositoryProvider.overrideWithValue(repository),
        ],
        home: sheetLauncher(
          (context) => showModalBottomSheet<bool>(
            context: context,
            isScrollControlled: true,
            builder: (_) => SermonDiscussionResponseSheet(guide: _guide),
          ),
        ),
      ),
    );
    Future<void> openAndFill() async {
      await tester.tap(find.text('Open form'));
      await tester.pumpAndSettle();
      await tester.enterText(find.byType(TextField), 'My response');
    }

    await openAndFill();
    await submitSheet(tester, 'Submit');
    await submitSheet(tester, 'Submit');
    expect(
      find.text(AppLocalizationsEn().submissionAlreadySentError),
      findsOneWidget,
    );
    await closeSheet(tester);
    await openAndFill();
    await submitSheet(tester, 'Submit');

    expect(find.byType(SermonDiscussionResponseSheet), findsNothing);
    expect(repository.sentIds, hasLength(3));
    expect(repository.sentIds[1], repository.sentIds[0]);
    expect(repository.sentIds[2], isNot(repository.sentIds[0]));
  });
}

final _guide = SermonDiscussionGuide(
  id: 'guide-1',
  sermonId: 'sermon-1',
  title: 'Discussion guide',
  summary: '',
  status: SermonDiscussionGuideStatus.published,
  audienceType: SermonDiscussionAudienceType.public,
  audienceId: null,
  questions: const [],
  actionSteps: const [],
  prayerPrompts: const [],
  publishedAt: DateTime.utc(2026, 7, 13),
  createdAt: DateTime.utc(2026, 7, 13),
  updatedAt: DateTime.utc(2026, 7, 13),
);

/// Records each response's submission id and fails a send for each of
/// [failures], in order.
class _RecordingGuideRepository extends MockSermonDiscussionGuideRepository {
  final sentIds = <String>[];
  final failures = <Object>[];

  @override
  Future<SermonDiscussionResponse> createResponse({
    required String clientRequestId,
    required String guideId,
    required SermonDiscussionIdentity identity,
    required String content,
    String? questionId,
  }) {
    sentIds.add(clientRequestId);
    if (failures.isNotEmpty) {
      throw failures.removeAt(0);
    }
    return super.createResponse(
      clientRequestId: clientRequestId,
      guideId: guideId,
      identity: identity,
      content: content,
      questionId: questionId,
    );
  }
}
