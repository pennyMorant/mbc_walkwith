import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/submission_id.dart';
import 'package:mbc_walkwith/core/identity/current_identity.dart';
import 'package:mbc_walkwith/features/newcomers/application/newcomer_actions.dart';
import 'package:mbc_walkwith/features/newcomers/data/newcomer_repository.dart';
import 'package:mbc_walkwith/features/newcomers/domain/newcomer_form.dart';
import 'package:mbc_walkwith/features/newcomers/domain/newcomer_submission.dart';

import 'life_test_fakes.dart';

/// `NewcomerActions.submit` checks the form as `newcomerCreateRequestSchema`
/// does and sends it as the identity resolved when it runs.
void main() {
  group('form rule', () {
    test('a name is required', () {
      expect(
        NewcomerForm(
          displayName: '  ',
          email: 'grace@example.com',
          preferredLanguage: 'en',
        ).problemFor(externalUserId: 'ext_1'),
        NewcomerFormProblem.nameMissing,
      );
    });

    test('an email, when given, must be one', () {
      expect(
        NewcomerForm(
          displayName: 'Grace',
          email: 'grace at example',
          preferredLanguage: 'en',
        ).problemFor(externalUserId: 'ext_1'),
        NewcomerFormProblem.emailInvalid,
      );
    });

    test('an email passes exactly when zod\'s .email() accepts it', () {
      // What `z.string().trim().email()` (zod 3.25.76) answers for each.
      const zodAnswers = {
        'grace@example.com': true,
        "o'brien@example.co.uk": true,
        'A+B@EX.COM': true,
        'a_b@example.com': true,
        'a@b-.com': true,
        'josé@example.com': false,
        '用户@例子.中国': false,
        'a@b.c': false,
        'a..b@example.com': false,
        'user@exa_mple.com': false,
        '.a@example.com': false,
        'a.@example.com': false,
        'a@-example.com': false,
      };
      for (final MapEntry(key: email, value: accepted) in zodAnswers.entries) {
        expect(
          NewcomerForm(
            displayName: 'Grace',
            email: email,
            preferredLanguage: 'en',
          ).problemFor(externalUserId: 'ext_1'),
          accepted ? isNull : NewcomerFormProblem.emailInvalid,
          reason: email,
        );
      }
    });

    test('names, phones and interests stay within the schema\'s lengths', () {
      NewcomerFormProblem? problem({
        String name = 'Grace',
        String? phone,
        String? interest,
      }) => NewcomerForm(
        displayName: name,
        phone: phone,
        interest: interest,
        preferredLanguage: 'en',
      ).problemFor(externalUserId: 'ext_1');

      expect(problem(name: 'a' * 120), isNull);
      expect(problem(name: 'a' * 121), NewcomerFormProblem.nameTooLong);
      // zod counts UTF-16 code units, as Dart's String.length does.
      expect(problem(name: '😀' * 61), NewcomerFormProblem.nameTooLong);
      expect(problem(phone: '1' * 60), isNull);
      expect(problem(phone: '1' * 61), NewcomerFormProblem.phoneTooLong);
      expect(problem(interest: 'a' * 2000), isNull);
      expect(
        problem(interest: 'a' * 2001),
        NewcomerFormProblem.interestTooLong,
      );
      // zod trims before it counts, as the form does.
      expect(problem(phone: ' ${'1' * 60} '), isNull);
      expect(problem(interest: '\n${'a' * 2000}\n'), isNull);
    });

    test('the limits are the request text limits the form checks', () {
      expect(newcomerNameLimit.max, 120);
      expect(newcomerPhoneLimit.max, 60);
      expect(newcomerInterestLimit.max, 2000);
      expect(newcomerPreferredLanguageLimit.max, 32);
    });

    test('a locale tag longer than the schema accepts is not sent', () {
      expect(
        NewcomerForm(
          displayName: 'Grace',
          preferredLanguage: ' zh-Hant ',
        ).preferredLanguage,
        'zh-Hant',
      );
      expect(
        NewcomerForm(
          displayName: 'Grace',
          preferredLanguage: 'x' * 33,
        ).preferredLanguage,
        isEmpty,
      );
    });

    test('the installation identity, an email or a phone lets the church '
        'follow up', () {
      final nameOnly = NewcomerForm(
        displayName: 'Grace',
        email: ' ',
        phone: '',
        preferredLanguage: 'en',
      );
      expect(nameOnly.problemFor(externalUserId: 'ext_1'), isNull);
      expect(
        nameOnly.problemFor(externalUserId: null),
        NewcomerFormProblem.contactMissing,
      );
      expect(
        NewcomerForm(
          displayName: 'Grace',
          phone: '555-0100',
          preferredLanguage: 'en',
        ).problemFor(externalUserId: null),
        isNull,
      );
    });
  });

  test('submit sends the trimmed form as the identity resolved when it '
      'runs', () async {
    final repository = _RecordingNewcomerRepository();
    final identity = Completer<CurrentIdentity>();
    final container = ProviderContainer(
      overrides: [
        newcomerRepositoryProvider.overrideWithValue(repository),
        currentIdentityProvider.overrideWith((ref) => identity.future),
      ],
    );
    addTearDown(container.dispose);

    final sent = container
        .read(newcomerActionsProvider)
        .submit(
          NewcomerForm(
            displayName: ' Grace Visitor ',
            email: ' grace@example.com ',
            interest: '',
            preferredLanguage: 'es',
          ),
          submission: SubmissionId(),
        );
    await Future<void>.delayed(Duration.zero);
    expect(repository.calls, isEmpty);
    identity.complete(
      const CurrentIdentity(externalUserId: 'ext_1', session: lifeTestMember),
    );
    await sent;

    final call = repository.calls.single;
    expect(call.identity.externalUserId, 'ext_1');
    expect(call.identity.session, lifeTestMember);
    expect(call.displayName, 'Grace Visitor');
    expect(call.email, 'grace@example.com');
    expect(call.phone, isNull);
    expect(call.interest, isNull);
    expect(call.preferredLanguage, 'es');
  });

  test('submit sends nothing for a form the backend would refuse', () async {
    final repository = _RecordingNewcomerRepository();
    final container = ProviderContainer(
      overrides: [
        newcomerRepositoryProvider.overrideWithValue(repository),
        currentIdentityProvider.overrideWith(
          (ref) async => const CurrentIdentity(externalUserId: 'ext_1'),
        ),
      ],
    );
    addTearDown(container.dispose);

    await expectLater(
      container
          .read(newcomerActionsProvider)
          .submit(
            NewcomerForm(displayName: '', preferredLanguage: 'en'),
            submission: SubmissionId(),
          ),
      throwsA(
        isA<NewcomerFormInvalid>().having(
          (error) => error.problem,
          'problem',
          NewcomerFormProblem.nameMissing,
        ),
      ),
    );
    expect(repository.calls, isEmpty);
  });
}

typedef _Call = ({
  NewcomerIdentity identity,
  String displayName,
  String preferredLanguage,
  String? email,
  String? phone,
  String? interest,
});

class _RecordingNewcomerRepository implements NewcomerRepository {
  final calls = <_Call>[];

  @override
  Future<NewcomerSubmission> submitNewcomer({
    required NewcomerIdentity identity,
    required String clientRequestId,
    required String displayName,
    required String preferredLanguage,
    String? email,
    String? phone,
    String? interest,
  }) async {
    calls.add((
      identity: identity,
      displayName: displayName,
      preferredLanguage: preferredLanguage,
      email: email,
      phone: phone,
      interest: interest,
    ));
    return NewcomerSubmission(
      id: 'newcomer-1',
      displayName: displayName,
      status: NewcomerStatus.newProfile,
      createdAt: DateTime.utc(2026, 12, 23),
    );
  }
}
