import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/submission_id.dart';
import 'package:mbc_walkwith/features/serving/application/serving_actions.dart';
import 'package:mbc_walkwith/features/serving/application/serving_providers.dart';
import 'package:mbc_walkwith/features/serving/data/serving_repository.dart';
import 'package:mbc_walkwith/features/serving/domain/serving_availability.dart';
import 'package:mbc_walkwith/features/serving/presentation/widgets/serving_availability_sheet.dart';
import 'package:mbc_walkwith/l10n/app_localizations_en.dart';

import 'life_test_fakes.dart';
import 'member_session_test_support.dart';
import 'submission_retry_support.dart';

/// An availability form sends one submission id while it retries, so the
/// backend saves the record once instead of refusing the retry for
/// overlapping it; a saved record, or the form opened again, starts a new
/// submission.
void main() {
  ProviderContainer containerWith(RecordingServingRepository repository) {
    return ProviderContainer.test(
      overrides: [
        memberSessionOverride(lifeTestMember),
        servingRepositoryProvider.overrideWithValue(repository),
      ],
    );
  }

  final draft = ServingAvailabilityDraft(
    startsAt: DateTime.utc(2032, 1, 4, 9),
    endsAt: DateTime.utc(2032, 1, 4, 12),
    status: ServingAvailabilityStatus.available,
  );

  test(
    'a retry after no answer resends the id; a saved one moves on',
    () async {
      final repository = RecordingServingRepository()..failures.add(noAnswer);
      final actions = containerWith(repository).read(servingActionsProvider);
      final submission = SubmissionId();
      Future<void> save() =>
          actions.addAvailability(draft, submission: submission);

      await expectLater(save(), throwsA(same(noAnswer)));
      await save();
      await save();

      expect(repository.sentIds, hasLength(3));
      expect(repository.sentIds[1], repository.sentIds[0]);
      expect(repository.sentIds[2], isNot(repository.sentIds[1]));
    },
  );

  test('a refusal as already sent reads the availability again', () async {
    final repository = RecordingServingRepository()
      ..failures.add(alreadySentConflict);
    final container = containerWith(repository);
    await watchAll(container, [servingAvailabilityProvider.future]);
    final submission = SubmissionId();
    final id = submission.value;

    await expectLater(
      container
          .read(servingActionsProvider)
          .addAvailability(draft, submission: submission),
      throwsA(same(alreadySentConflict)),
    );
    await watchAll(container, [servingAvailabilityProvider.future]);

    expect(repository.reads, 2);
    expect(submission.value, id);
  });

  testWidgets('the form keeps its id across retries, shows a conflict in its '
      'own words, and starts a new submission when it opens again', (
    tester,
  ) async {
    final repository = RecordingServingRepository()
      ..failures.addAll([noAnswer, alreadySentConflict]);
    await tester.pumpWidget(
      lifeTestApp(
        overrides: [
          memberSessionOverride(lifeTestMember),
          servingRepositoryProvider.overrideWithValue(repository),
        ],
        home: sheetLauncher(ServingAvailabilitySheet.show),
      ),
    );
    Future<void> open() async {
      await tester.tap(find.text('Open form'));
      await tester.pumpAndSettle();
      await tester.enterText(find.byType(TextField).last, 'Mornings');
    }

    final saveLabel = AppLocalizationsEn().servingAvailabilitySaveAction;
    await open();
    await submitSheet(tester, saveLabel);
    await submitSheet(tester, saveLabel);
    expect(
      find.text(AppLocalizationsEn().submissionAlreadySentError),
      findsOneWidget,
    );
    await closeSheet(tester);
    await open();
    await submitSheet(tester, saveLabel);

    expect(find.byType(ServingAvailabilitySheet), findsNothing);
    expect(repository.sentIds, hasLength(3));
    expect(repository.sentIds[1], repository.sentIds[0]);
    expect(repository.sentIds[2], isNot(repository.sentIds[0]));
  });
}
