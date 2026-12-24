import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/features/life/domain/event_registration_party_choice.dart';
import 'package:mbc_walkwith/features/life/domain/life_post.dart';
import 'package:mbc_walkwith/features/life/presentation/widgets/event_registration_card.dart';
import 'package:mbc_walkwith/features/life/presentation/widgets/event_registration_pending_action.dart';
import 'package:mbc_walkwith/features/life/presentation/widgets/life_post_card.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:mbc_walkwith/shared/widgets/app_button.dart';
import 'package:mbc_walkwith/theme/app_theme.dart';

void main() {
  testWidgets(
    'registration actions fit Spanish large text and load only one action',
    (tester) async {
      tester.view.physicalSize = const Size(320, 760);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final noteController = TextEditingController(text: 'Necesito ayuda');
      addTearDown(noteController.dispose);

      await tester.pumpWidget(
        MaterialApp(
          locale: const Locale('es'),
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          theme: AppTheme.build(null, Brightness.light),
          builder: (context, child) => MediaQuery(
            data: MediaQuery.of(context)
                .copyWith(textScaler: const TextScaler.linear(1.3)),
            child: child!,
          ),
          home: Scaffold(
            body: SingleChildScrollView(
              padding: const EdgeInsets.all(20),
              child: EventRegistrationCard(
                post: LifePost(
                  id: 'family-retreat',
                  type: LifePostType.event,
                  title: 'Retiro familiar',
                  body: 'Detalles del retiro.',
                  meta: '',
                  iconName: 'event',
                  registrationEnabled: true,
                  registrationCapacity: 40,
                  registrationMaxPartySize: 5,
                  registrationSummary: const EventRegistrationSummary(
                    enabled: true,
                    capacity: 40,
                    registeredCount: 12,
                    remainingCount: 28,
                    myRegistrationStatus: EventRegistrationStatus.confirmed,
                    myPartySize: 3,
                    myNote: 'Necesito ayuda',
                  ),
                ),
                pendingAction: EventRegistrationPendingAction.update,
                isSignedIn: true,
                onSignIn: _noop,
                onRegister: _noop,
                onUpdate: _noop,
                onCancel: _noop,
                onCheckIn: _noop,
                noteController: noteController,
                partyChoice: const EventRegistrationPartyChoice.picked(3),
                onPartySizeChanged: _ignorePartySize,
              ),
            ),
          ),
        ),
      );
      await tester.pump();

      expect(find.text('Actualizar inscripción'), findsOneWidget);
      expect(find.byType(CircularProgressIndicator), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets('a checked-in registration offers no cancel or change, which '
      'the backend refuses', (tester) async {
    var cancelled = false;
    await tester.pumpWidget(
      _cardApp(
        post: _post(
          summary: EventRegistrationSummary(
            enabled: true,
            capacity: 40,
            registeredCount: 2,
            remainingCount: 38,
            myRegistrationStatus: EventRegistrationStatus.checkedIn,
            myPartySize: 2,
            myCheckedInAt: DateTime.utc(2027, 3, 1, 9),
            myCheckInMethod: EventCheckInMethod.onsiteQr,
          ),
        ),
        onCancel: () => cancelled = true,
      ),
    );

    final cancel = _button(tester, 'Cancel registration');
    expect(cancel.onPressed, isNull);
    expect(_button(tester, 'Save changes').onPressed, isNull);
    expect(find.text('Scan onsite code'), findsNothing);
    await tester.tap(find.text('Cancel registration'), warnIfMissed: false);
    expect(cancelled, isFalse);
  });

  testWidgets('without a party size to send the card says why: a saved '
      'party the event cannot take or a pick that no longer fits', (
    tester,
  ) async {
    EventRegistrationSummary confirmed(int registeredCount) =>
        EventRegistrationSummary(
          enabled: true,
          capacity: 10,
          registeredCount: registeredCount,
          remainingCount: (10 - registeredCount).clamp(0, 10),
          myRegistrationStatus: EventRegistrationStatus.confirmed,
          myPartySize: 3,
        );
    const overLimit = 'Your registration is for 3 people';
    const pickAgain = 'Choose a smaller party size.';
    Future<void> pumpCard(LifePost post, EventRegistrationPartyChoice choice) =>
        tester.pumpWidget(_cardApp(post: post, partyChoice: choice));

    final overbooked = _post(summary: confirmed(12));
    await pumpCard(
      overbooked,
      EventRegistrationPartyChoice.startingFor(overbooked),
    );
    expect(find.textContaining(overLimit), findsOneWidget);
    expect(find.text(pickAgain), findsNothing);

    final fits = _post(summary: confirmed(9));
    await pumpCard(fits, EventRegistrationPartyChoice.startingFor(fits));
    expect(find.textContaining(overLimit), findsNothing);
    expect(find.text(pickAgain), findsNothing);

    // A new registration whose pick of 3 no longer fits the 2 spots left.
    final twoLeft = _post(
      summary: const EventRegistrationSummary(
        enabled: true,
        capacity: 10,
        registeredCount: 8,
        remainingCount: 2,
      ),
    );
    await pumpCard(
      twoLeft,
      const EventRegistrationPartyChoice.picked(3).keptFor(twoLeft),
    );
    expect(find.text(pickAgain), findsOneWidget);
    expect(find.textContaining(overLimit), findsNothing);
  });

  testWidgets('without a registration summary the card says the status is '
      'unavailable offline instead of inventing spots', (tester) async {
    await tester.pumpWidget(_cardApp(post: _post(summary: null)));

    expect(
      find.text(
        'Spots and your registration are not available offline. Connect to '
        'the internet to register or make changes.',
      ),
      findsOneWidget,
    );
    expect(find.textContaining('registered'), findsNothing);
    expect(find.byType(AppButton), findsNothing);
    expect(find.byType(TextField), findsNothing);
  });

  testWidgets('a post card without a registration summary invents no spots', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        localizationsDelegates: AppLocalizations.localizationsDelegates,
        supportedLocales: AppLocalizations.supportedLocales,
        locale: const Locale('en'),
        home: Scaffold(body: LifePostCard(post: _post(summary: null))),
      ),
    );

    expect(find.text('Event registration'), findsOneWidget);
    expect(find.textContaining('registered'), findsNothing);
  });
}

LifePost _post({required EventRegistrationSummary? summary}) {
  return LifePost(
    id: 'picnic',
    type: LifePostType.event,
    title: 'Church picnic',
    body: '',
    meta: '',
    iconName: 'event',
    registrationEnabled: true,
    registrationCapacity: 40,
    registrationMaxPartySize: 4,
    registrationSummary: summary,
  );
}

Widget _cardApp({
  required LifePost post,
  VoidCallback? onCancel,
  EventRegistrationPartyChoice partyChoice =
      const EventRegistrationPartyChoice.picked(1),
}) {
  final noteController = TextEditingController();
  return MaterialApp(
    localizationsDelegates: AppLocalizations.localizationsDelegates,
    supportedLocales: AppLocalizations.supportedLocales,
    locale: const Locale('en'),
    home: Scaffold(
      body: SingleChildScrollView(
        child: EventRegistrationCard(
          post: post,
          pendingAction: null,
          isSignedIn: true,
          onSignIn: _noop,
          onRegister: _noop,
          onUpdate: _noop,
          onCancel: onCancel ?? _noop,
          onCheckIn: _noop,
          noteController: noteController,
          partyChoice: partyChoice,
          onPartySizeChanged: _ignorePartySize,
        ),
      ),
    ),
  );
}

AppButton _button(WidgetTester tester, String label) => tester
    .widgetList<AppButton>(find.byType(AppButton))
    .singleWhere((button) => button.label == label);

void _noop() {}

void _ignorePartySize(int value) {}
