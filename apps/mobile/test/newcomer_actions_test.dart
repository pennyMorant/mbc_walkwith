import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/identity/current_identity.dart';
import 'package:mbc_walkwith/features/life/application/newcomer_actions.dart';
import 'package:mbc_walkwith/features/life/data/newcomer_repository.dart';
import 'package:mbc_walkwith/features/life/domain/newcomer_form.dart';
import 'package:mbc_walkwith/features/life/domain/newcomer_submission.dart';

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
          .submit(NewcomerForm(displayName: '', preferredLanguage: 'en')),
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
