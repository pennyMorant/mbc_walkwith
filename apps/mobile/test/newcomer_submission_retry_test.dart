import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/submission_id.dart';
import 'package:mbc_walkwith/core/identity/current_identity.dart';
import 'package:mbc_walkwith/features/newcomers/application/newcomer_actions.dart';
import 'package:mbc_walkwith/features/newcomers/data/newcomer_repository.dart';
import 'package:mbc_walkwith/features/newcomers/domain/newcomer_form.dart';
import 'package:mbc_walkwith/features/newcomers/presentation/widgets/newcomer_welcome_sheet.dart';
import 'package:mbc_walkwith/l10n/app_localizations_en.dart';

import 'life_test_fakes.dart';
import 'submission_retry_support.dart';

/// A newcomer welcome form sends one submission id while it retries, so the
/// backend makes one profile; a sent form, or the form opened again, starts
/// a new submission.
void main() {
  final guest = currentIdentityProvider.overrideWith(
    (ref) async => const CurrentIdentity(externalUserId: 'ext_test'),
  );

  test('a retry after no answer resends the id; a sent one moves on', () async {
    final repository = RecordingNewcomerRepository()..failures.add(noAnswer);
    final container = ProviderContainer.test(
      overrides: [
        guest,
        newcomerRepositoryProvider.overrideWithValue(repository),
      ],
    );
    final submission = SubmissionId();
    Future<void> submit() => container
        .read(newcomerActionsProvider)
        .submit(
          NewcomerForm(displayName: 'Grace Visitor', preferredLanguage: 'en'),
          submission: submission,
        );

    await expectLater(submit(), throwsA(same(noAnswer)));
    await submit();
    await submit();

    expect(repository.sentIds, hasLength(3));
    expect(repository.sentIds[1], repository.sentIds[0]);
    expect(repository.sentIds[2], isNot(repository.sentIds[1]));
  });

  testWidgets('the form keeps its id across retries, shows a conflict in its '
      'own words, and starts a new submission when it opens again', (
    tester,
  ) async {
    final repository = RecordingNewcomerRepository()
      ..failures.addAll([noAnswer, alreadySentConflict]);
    await tester.pumpWidget(
      lifeTestApp(
        overrides: [
          guest,
          newcomerRepositoryProvider.overrideWithValue(repository),
        ],
        home: sheetLauncher(NewcomerWelcomeSheet.show),
      ),
    );
    Future<void> openAndFill() async {
      await tester.tap(find.text('Open form'));
      await tester.pumpAndSettle();
      final fields = find.byType(TextField);
      await tester.enterText(fields.at(0), 'Grace Visitor');
      await tester.enterText(fields.at(1), 'grace@example.com');
    }

    final submitLabel = AppLocalizationsEn().newcomerSubmitAction;
    await openAndFill();
    await submitSheet(tester, submitLabel);
    await submitSheet(tester, submitLabel);
    expect(
      find.text(AppLocalizationsEn().submissionAlreadySentError),
      findsOneWidget,
    );
    await closeSheet(tester);
    await openAndFill();
    await submitSheet(tester, submitLabel);

    expect(find.byType(NewcomerWelcomeSheet), findsNothing);
    expect(repository.sentIds, hasLength(3));
    expect(repository.sentIds[1], repository.sentIds[0]);
    expect(repository.sentIds[2], isNot(repository.sentIds[0]));
  });
}
