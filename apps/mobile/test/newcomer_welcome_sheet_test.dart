import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/core/identity/current_identity.dart';
import 'package:mbc_walkwith/features/newcomers/data/newcomer_repository.dart';
import 'package:mbc_walkwith/features/newcomers/domain/newcomer_submission.dart';
import 'package:mbc_walkwith/features/newcomers/presentation/widgets/newcomer_welcome_sheet.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';

void main() {
  testWidgets('submits a newcomer form only once during rapid taps', (
    tester,
  ) async {
    final repository = _PendingNewcomerRepository();
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          newcomerRepositoryProvider.overrideWithValue(repository),
          currentIdentityProvider.overrideWith(
            (ref) async => const CurrentIdentity(externalUserId: 'ext_test'),
          ),
        ],
        child: const MaterialApp(
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          home: Scaffold(body: NewcomerWelcomeSheet()),
        ),
      ),
    );

    final fields = find.byType(TextField);
    await tester.enterText(fields.at(0), 'Grace Visitor');
    await tester.enterText(fields.at(1), 'grace@example.com');
    final submitButton = find.text('Send to church team');
    await tester.tap(submitButton);
    await tester.tap(submitButton);

    expect(repository.submitCount, 1);

    repository.pending.completeError(StateError('test failure'));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
  });

  testWidgets('a form sent while the identity resolves is still sent after '
      'the sheet closes', (tester) async {
    final repository = _PendingNewcomerRepository();
    final identity = Completer<CurrentIdentity>();
    final sheetOpen = ValueNotifier(true);
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          newcomerRepositoryProvider.overrideWithValue(repository),
          currentIdentityProvider.overrideWith((ref) => identity.future),
        ],
        child: MaterialApp(
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          home: Scaffold(
            body: ValueListenableBuilder(
              valueListenable: sheetOpen,
              builder: (context, open, _) =>
                  open ? const NewcomerWelcomeSheet() : const SizedBox(),
            ),
          ),
        ),
      ),
    );

    final fields = find.byType(TextField);
    await tester.enterText(fields.at(0), 'Grace Visitor');
    await tester.enterText(fields.at(1), 'grace@example.com');
    await tester.tap(find.text('Send to church team'));
    await tester.pump();
    sheetOpen.value = false;
    await tester.pump();
    identity.complete(const CurrentIdentity(externalUserId: 'ext_test'));
    await tester.pump();

    expect(repository.submitCount, 1);
    repository.pending.completeError(StateError('test failure'));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
  });

  testWidgets('a name is enough: this installation lets the church follow '
      'up, as the backend accepts', (tester) async {
    final repository = _PendingNewcomerRepository();
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          newcomerRepositoryProvider.overrideWithValue(repository),
          currentIdentityProvider.overrideWith(
            (ref) async => const CurrentIdentity(externalUserId: 'ext_test'),
          ),
        ],
        child: const MaterialApp(
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          home: Scaffold(body: NewcomerWelcomeSheet()),
        ),
      ),
    );

    await tester.enterText(find.byType(TextField).at(0), 'Grace Visitor');
    await tester.tap(find.text('Send to church team'));
    await tester.pump();

    expect(find.text('Please leave an email or phone number.'), findsNothing);
    expect(repository.submitCount, 1);
    expect(repository.lastIdentity?.externalUserId, 'ext_test');
    repository.pending.completeError(StateError('test failure'));
    await tester.pumpAndSettle();
  });

  testWidgets('a form the backend would refuse shows why and sends nothing', (
    tester,
  ) async {
    final repository = _PendingNewcomerRepository();
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          newcomerRepositoryProvider.overrideWithValue(repository),
          currentIdentityProvider.overrideWith(
            (ref) async => const CurrentIdentity(externalUserId: 'ext_test'),
          ),
        ],
        child: const MaterialApp(
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          home: Scaffold(body: NewcomerWelcomeSheet()),
        ),
      ),
    );

    await tester.enterText(find.byType(TextField).at(0), 'Grace Visitor');
    await tester.enterText(find.byType(TextField).at(1), 'not-an-email');
    await tester.tap(find.text('Send to church team'));
    await tester.pumpAndSettle();

    expect(find.text('Please enter a valid email address.'), findsOneWidget);
    expect(repository.submitCount, 0);
  });

  testWidgets('a name the field takes but the schema refuses shows the '
      'schema\'s length and sends nothing', (tester) async {
    final repository = _PendingNewcomerRepository();
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          newcomerRepositoryProvider.overrideWithValue(repository),
          currentIdentityProvider.overrideWith(
            (ref) async => const CurrentIdentity(externalUserId: 'ext_test'),
          ),
        ],
        child: const MaterialApp(
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          home: Scaffold(body: NewcomerWelcomeSheet()),
        ),
      ),
    );

    // 61 emoji are 61 characters for the field's maxLength but 122 UTF-16
    // code units for zod's `.max(120)`.
    await tester.enterText(find.byType(TextField).at(0), '😀' * 61);
    await tester.tap(find.text('Send to church team'));
    await tester.pumpAndSettle();

    expect(
      find.text('Please use 120 characters or fewer for your name.'),
      findsOneWidget,
    );
    expect(repository.submitCount, 0);
  });

  testWidgets('the backend refusing the form shows the sheet\'s own copy, '
      'not its developer text', (tester) async {
    final repository = _PendingNewcomerRepository();
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          newcomerRepositoryProvider.overrideWithValue(repository),
          currentIdentityProvider.overrideWith(
            (ref) async => const CurrentIdentity(externalUserId: 'ext_test'),
          ),
        ],
        child: const MaterialApp(
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          home: Scaffold(body: NewcomerWelcomeSheet()),
        ),
      ),
    );

    await tester.enterText(find.byType(TextField).at(0), 'Grace Visitor');
    await tester.tap(find.text('Send to church team'));
    await tester.pump();
    repository.pending.completeError(
      const ApiError(
        message: 'Request validation failed.',
        statusCode: 400,
        code: 'validation_failed',
        category: ApiErrorCategory.validationError,
        nextAction: 'review_request',
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Request validation failed.'), findsNothing);
    expect(
      find.text(
        'Some details could not be accepted. Check the form and try again.',
      ),
      findsOneWidget,
    );
  });
}

class _PendingNewcomerRepository implements NewcomerRepository {
  final pending = Completer<NewcomerSubmission>();
  int submitCount = 0;
  NewcomerIdentity? lastIdentity;

  @override
  Future<NewcomerSubmission> submitNewcomer({
    required NewcomerIdentity identity,
    required String clientRequestId,
    required String displayName,
    required String preferredLanguage,
    String? email,
    String? phone,
    String? interest,
  }) {
    submitCount += 1;
    lastIdentity = identity;
    return pending.future;
  }
}
