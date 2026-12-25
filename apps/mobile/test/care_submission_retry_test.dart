import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_client.dart';
import 'package:mbc_walkwith/core/api/submission_id.dart';
import 'package:mbc_walkwith/core/config/app_config.dart';
import 'package:mbc_walkwith/features/care/application/care_actions.dart';
import 'package:mbc_walkwith/features/care/application/care_requests_provider.dart';
import 'package:mbc_walkwith/features/care/data/care_repository.dart';
import 'package:mbc_walkwith/features/care/domain/care_request.dart';
import 'package:mbc_walkwith/features/care/presentation/widgets/care_request_sheet.dart';
import 'package:mbc_walkwith/l10n/app_localizations_en.dart';

import 'life_test_fakes.dart';
import 'member_session_test_support.dart';
import 'submission_retry_support.dart';

/// A care request form sends one submission id while it retries, so the
/// backend makes the request once; a sent request, or the form opened
/// again, starts a new submission.
void main() {
  ProviderContainer containerWith(RecordingCareRepository repository) {
    return ProviderContainer.test(
      overrides: [
        memberSessionOverride(lifeTestMember),
        careRepositoryProvider.overrideWithValue(repository),
      ],
    );
  }

  test('a retry after no answer resends the id; a sent one moves on', () async {
    final repository = RecordingCareRepository()..failures.add(noAnswer);
    final container = containerWith(repository);
    final submission = SubmissionId();
    Future<void> submit() => container
        .read(careActionsProvider)
        .submit(
          submission: submission,
          title: 'Care',
          body: 'Please call.',
          privacyLevel: CarePrivacyLevel.pastoralOnly,
        );

    await expectLater(submit(), throwsA(same(noAnswer)));
    await submit();
    await submit();

    expect(repository.sentIds, hasLength(3));
    expect(repository.sentIds[1], repository.sentIds[0]);
    expect(repository.sentIds[2], isNot(repository.sentIds[1]));
  });

  test('a refusal as already sent reads the care requests again', () async {
    final repository = RecordingCareRepository()
      ..failures.add(alreadySentConflict);
    final container = containerWith(repository);
    await watchAll(container, [careRequestsProvider.future]);
    final submission = SubmissionId();
    final id = submission.value;

    await expectLater(
      container
          .read(careActionsProvider)
          .submit(
            submission: submission,
            title: 'Care',
            body: 'Please call again.',
            privacyLevel: CarePrivacyLevel.pastoralOnly,
          ),
      throwsA(same(alreadySentConflict)),
    );
    await watchAll(container, [careRequestsProvider.future]);

    expect(repository.reads, 2);
    expect(submission.value, id);
  });

  test('the request carries the submission id', () async {
    final sent = <Object?>[];
    final dio = Dio(BaseOptions(baseUrl: 'http://localhost:3020/v1'));
    dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) {
          sent.add(options.data);
          handler.resolve(
            Response<Object?>(
              requestOptions: options,
              statusCode: 200,
              data: const {'data': _createdCareJson, 'meta': {}},
            ),
          );
        },
      ),
    );
    final repository = ApiCareRepository(
      apiClient: ApiClient(
        config: const AppConfig(
          apiBaseUrl: 'http://localhost:3020/v1',
          useMockRemoteData: false,
        ),
        dio: dio,
      ),
    );

    await repository.submitRequest(
      session: lifeTestMember,
      clientRequestId: _submissionId,
      title: 'Care',
      body: 'Please call.',
      privacyLevel: CarePrivacyLevel.assignedTeam,
    );

    expect(sent, [
      {
        'clientRequestId': _submissionId,
        'title': 'Care',
        'body': 'Please call.',
        'privacyLevel': 'assigned_team',
      },
    ]);
  });

  testWidgets('the form keeps its id across retries, shows a conflict in its '
      'own words, and starts a new submission when it opens again', (
    tester,
  ) async {
    final repository = RecordingCareRepository()
      ..failures.addAll([noAnswer, alreadySentConflict]);
    await tester.pumpWidget(
      lifeTestApp(
        overrides: [
          memberSessionOverride(lifeTestMember),
          careRepositoryProvider.overrideWithValue(repository),
        ],
        home: sheetLauncher(CareRequestSheet.show),
      ),
    );
    Future<void> openAndFill() async {
      await tester.tap(find.text('Open form'));
      await tester.pumpAndSettle();
      final fields = find.byType(TextField);
      await tester.enterText(fields.at(0), 'Care title');
      await tester.enterText(fields.at(1), 'Please call me this week.');
    }

    final submitLabel = AppLocalizationsEn().careSubmitAction;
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

    expect(find.byType(CareRequestSheet), findsNothing);
    expect(repository.sentIds, hasLength(3));
    expect(repository.sentIds[1], repository.sentIds[0]);
    expect(repository.sentIds[2], isNot(repository.sentIds[0]));
  });
}

const _submissionId = '3c2b1a09-8f7e-4d6c-9b5a-4f3e2d1c0b9a';

const _createdCareJson = {
  'id': 'care-1',
  'userId': 'member-1',
  'memberDisplayName': 'Synthetic Member',
  'memberEmail': 'member@example.com',
  'title': 'Care',
  'body': 'Please call.',
  'status': 'submitted',
  'privacyLevel': 'assigned_team',
  'assigneeName': '',
  'nextFollowUpAt': null,
  'createdAt': '2026-06-20T18:00:00.000Z',
  'updatedAt': '2026-06-20T18:00:00.000Z',
};
