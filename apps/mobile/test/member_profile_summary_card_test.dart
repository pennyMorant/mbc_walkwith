import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/features/courses/application/course_providers.dart';
import 'package:mbc_walkwith/features/groups/application/group_providers.dart';
import 'package:mbc_walkwith/features/groups/domain/ministry_group.dart';
import 'package:mbc_walkwith/features/mine/presentation/widgets/member_profile_summary_card.dart';
import 'package:mbc_walkwith/features/serving/application/serving_providers.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:mbc_walkwith/theme/app_theme.dart';

import 'member_session_test_support.dart';

void main() {
  testWidgets('profile summary stacks Spanish labels for large text', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(320, 640);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      _app(
        textScaler: const TextScaler.linear(1.3),
        child: const MemberProfileSummaryCard(member: _member),
      ),
    );

    final l10n = AppLocalizations.of(
      tester.element(find.byType(MemberProfileSummaryCard)),
    )!;
    final emailLabel = find.text(l10n.memberEmailLabel);
    final emailValue = find.text('member.with.long.email@example.com');
    expect(emailLabel, findsOneWidget);
    expect(emailValue, findsOneWidget);
    expect(find.text('Activo'), findsOneWidget);
    expect(find.text('active'), findsNothing);
    await tester.pumpAndSettle();
    expect(find.text('Grupo de compañerismo en español'), findsOneWidget);
    expect(find.text('group-1'), findsNothing);
    expect(
      tester.getTopLeft(emailValue).dy,
      greaterThan(tester.getTopLeft(emailLabel).dy),
    );
    expect(tester.takeException(), isNull);
  });

  testWidgets(
    'profile summary keeps label and value inline when space allows',
    (tester) async {
      await tester.pumpWidget(
        _app(
          width: 560,
          child: const MemberProfileSummaryCard(member: _member),
        ),
      );

      final l10n = AppLocalizations.of(
        tester.element(find.byType(MemberProfileSummaryCard)),
      )!;
      expect(
        tester.getTopLeft(find.text(l10n.memberEmailLabel)).dy,
        tester.getTopLeft(find.text('member.with.long.email@example.com')).dy,
      );
    },
  );
}

Widget _app({
  required Widget child,
  double? width,
  TextScaler textScaler = TextScaler.noScaling,
}) {
  return ProviderScope(
    overrides: [
      memberSessionOverride(
        const MemberSession(accessToken: 'member-token', member: _member),
      ),
      myMinistryGroupsProvider.overrideWith(
        (ref) => loadedForCurrentMember(ref, const [_fellowshipGroup]),
      ),
      myCoursesProvider.overrideWith(
        (ref) => loadedForCurrentMember(ref, const []),
      ),
      servingAssignmentsProvider.overrideWith(
        (ref) => loadedForCurrentMember(ref, const []),
      ),
    ],
    child: _localizedApp(child: child, width: width, textScaler: textScaler),
  );
}

Widget _localizedApp({
  required Widget child,
  required double? width,
  required TextScaler textScaler,
}) {
  return MaterialApp(
    locale: const Locale('es'),
    localizationsDelegates: AppLocalizations.localizationsDelegates,
    supportedLocales: AppLocalizations.supportedLocales,
    theme: AppTheme.build(null, Brightness.light),
    builder: (context, appChild) => MediaQuery(
      data: MediaQuery.of(context).copyWith(textScaler: textScaler),
      child: appChild!,
    ),
    home: Scaffold(
      body: Center(
        child: SizedBox(
          width: width,
          child: Padding(padding: const EdgeInsets.all(20), child: child),
        ),
      ),
    ),
  );
}

const _member = MemberProfile(
  id: 'member-1',
  email: 'member.with.long.email@example.com',
  displayName: 'Member',
  roles: [MemberRole.member],
  appLocale: 'es',
  fellowshipGroupId: 'group-1',
  notificationSettings: MemberNotificationSettings.defaults,
);

const _fellowshipGroup = MinistryGroup(
  id: 'group-1',
  name: 'Grupo de compañerismo en español',
  description: '',
  meetingTime: '',
  location: '',
  leaderName: '',
  visibility: VisibilityLevel.members,
  status: MinistryGroupStatus.active,
  capacity: null,
  memberCount: 8,
  myApplicationId: null,
  myApplicationStatus: null,
  myMembershipStatus: GroupMembershipStatus.active,
);
