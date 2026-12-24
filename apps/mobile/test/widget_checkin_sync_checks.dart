part of 'widget_test.dart';

/// The App sends queued reading plan check-ins for each account that signs
/// in or out, even while a sign-in screen covers the tabs.
void registerCheckinSyncWidgetChecks() {
  testWidgets('a sign-in behind a covering route sends queued check-ins', (
    tester,
  ) async {
    final session = ControlledMemberSessionNotifier(Future.value(null));
    final sends = <String>[];
    final harness = await _testApp(
      memberSession: memberSessionProvider.overrideWith(() => session),
      providerOverrides: [
        readingPlanCheckinSenderProvider.overrideWith(
          (ref) => _RecordingCheckinSync(ref, sends),
        ),
      ],
    );
    addTearDown(harness.close);
    await tester.runAsync(harness.seedBible);
    await tester.pumpWidget(harness.widget);
    await _pumpUntilFound(tester, find.text('Bible'));
    final sendsAtStart = sends.length;
    expect(sendsAtStart, greaterThan(0));

    // The sign-in screen covers the tabs, so their consumers are paused.
    GoRouter.of(tester.element(find.text('Bible').first)).push('/auth/login');
    await tester.pumpAndSettle();
    session.adopt(_checkinSyncMember);
    await tester.pumpAndSettle();

    expect(sends.length, sendsAtStart + 1);
  });
}

const _checkinSyncMember = MemberSession(
  accessToken: 'member-token',
  member: MemberProfile(
    id: 'member-1',
    email: 'member@example.com',
    displayName: 'Member',
    roles: [MemberRole.member],
    appLocale: 'en',
    fellowshipGroupId: null,
    notificationSettings: MemberNotificationSettings.defaults,
  ),
);

class _RecordingCheckinSync extends ReadingPlanCheckinSync {
  _RecordingCheckinSync(super.ref, this._sends);

  final List<String> _sends;

  @override
  Future<void> sendQueued() async => _sends.add('send');
}
