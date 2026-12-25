import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/submission_id.dart';
import 'package:mbc_walkwith/features/prayer/application/prayer_actions.dart';
import 'package:mbc_walkwith/features/prayer/application/prayer_request_providers.dart';
import 'package:mbc_walkwith/features/prayer/data/prayer_repository.dart';
import 'package:mbc_walkwith/features/prayer/domain/prayer_request.dart';
import 'package:mbc_walkwith/features/prayer/presentation/widgets/prayer_request_sheet.dart';
import 'package:mbc_walkwith/l10n/app_localizations_en.dart';

import 'life_test_fakes.dart';
import 'member_session_test_support.dart';
import 'submission_retry_support.dart';

/// A prayer request form sends one submission id while it retries, so the
/// backend makes the request once; a sent request, or the form opened
/// again, starts a new submission.
void main() {
  test(
    'a guest retry after no answer resends the id; a sent one moves on',
    () async {
      final repository = RecordingPrayerRepository()..failures.add(noAnswer);
      final container = ProviderContainer.test(
        overrides: [
          memberSessionOverride(null),
          prayerRepositoryProvider.overrideWithValue(repository),
        ],
      );
      final submission = SubmissionId();
      Future<void> submit() => container
          .read(prayerActionsProvider)
          .submit(
            submission: submission,
            title: 'Prayer',
            body: 'Please pray.',
            visibility: PrayerVisibility.private,
            submitterName: 'Visitor',
          );

      await expectLater(submit(), throwsA(same(noAnswer)));
      await submit();
      await submit();

      expect(repository.sentIds, hasLength(3));
      expect(repository.sentIds[1], repository.sentIds[0]);
      expect(repository.sentIds[2], isNot(repository.sentIds[1]));
      expect(submission.value, isNot(repository.sentIds[2]));
    },
  );

  test('a refusal as already sent reads the prayer lists again', () async {
    final repository = RecordingPrayerRepository()
      ..failures.add(alreadySentConflict);
    final container = ProviderContainer.test(
      overrides: [
        memberSessionOverride(lifeTestMember),
        prayerRepositoryProvider.overrideWithValue(repository),
      ],
    );
    final watched = [
      publicPrayerFeedProvider.future,
      sharedPrayerFeedProvider.future,
      memberPrayerRequestsProvider.future,
    ];
    await watchAll(container, watched);
    final submission = SubmissionId();
    final id = submission.value;

    await expectLater(
      container
          .read(prayerActionsProvider)
          .submit(
            submission: submission,
            title: 'Prayer',
            body: 'Please pray again.',
            visibility: PrayerVisibility.members,
          ),
      throwsA(same(alreadySentConflict)),
    );
    await watchAll(container, watched);

    expect(repository.reads, {'public': 2, 'shared': 2, 'own': 2});
    expect(submission.value, id);
  });

  testWidgets('the form keeps its id across retries, shows a conflict in its '
      'own words, and starts a new submission when it opens again', (
    tester,
  ) async {
    final repository = RecordingPrayerRepository()
      ..failures.addAll([noAnswer, alreadySentConflict]);
    await tester.pumpWidget(
      lifeTestApp(
        overrides: [
          memberSessionOverride(null),
          prayerRepositoryProvider.overrideWithValue(repository),
        ],
        home: sheetLauncher(PrayerRequestSheet.show),
      ),
    );
    Future<void> openAndFill() async {
      await tester.tap(find.text('Open form'));
      await tester.pumpAndSettle();
      final fields = find.byType(TextField);
      await tester.enterText(fields.at(0), 'Prayer title');
      await tester.enterText(fields.at(1), 'Please pray for this request.');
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

    expect(find.byType(PrayerRequestSheet), findsNothing);
    expect(repository.sentIds, hasLength(3));
    expect(repository.sentIds[1], repository.sentIds[0]);
    expect(repository.sentIds[2], isNot(repository.sentIds[0]));
  });
}
