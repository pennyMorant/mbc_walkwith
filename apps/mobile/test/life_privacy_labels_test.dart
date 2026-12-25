import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/features/care/domain/care_request.dart';
import 'package:mbc_walkwith/features/care/presentation/widgets/care_request_card.dart';
import 'package:mbc_walkwith/features/prayer/domain/prayer_feed.dart';
import 'package:mbc_walkwith/features/prayer/domain/prayer_request.dart';
import 'package:mbc_walkwith/features/prayer/presentation/widgets/prayer_request_card.dart';
import 'package:mbc_walkwith/features/prayer/presentation/widgets/prayer_request_section.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:mbc_walkwith/theme/app_theme.dart';

void main() {
  testWidgets('prayer cards display public visibility explicitly', (
    tester,
  ) async {
    await tester.pumpWidget(
      _localizedApp(
        child: PrayerRequestCard(request: _publicPrayerRequest, isMine: false),
      ),
    );

    expect(find.text('Public'), findsOneWidget);
    expect(find.text('Private'), findsNothing);
  });

  testWidgets('prayer section keeps member copy before public duplicate', (
    tester,
  ) async {
    await tester.pumpWidget(
      _localizedApp(
        child: PrayerRequestSection(
          feedAsync: AsyncData(
            PrayerFeed(
              items: [_publicDuplicatePrayerRequest],
              nextCursor: null,
            ),
          ),
          ownRequestsAsync: AsyncData([_memberDuplicatePrayerRequest]),
          memberSession: _memberSession,
        ),
      ),
    );

    expect(find.text('Member copy'), findsOneWidget);
    expect(find.text('Public copy'), findsNothing);
  });

  testWidgets('prayer cards label every visibility', (tester) async {
    const labels = {
      PrayerVisibility.private: 'Private',
      PrayerVisibility.public: 'Public',
      PrayerVisibility.members: 'Members',
      PrayerVisibility.group: 'Group',
    };
    expect(labels.keys, unorderedEquals(PrayerVisibility.values));

    for (final entry in labels.entries) {
      await tester.pumpWidget(
        _localizedApp(
          child: PrayerRequestCard(
            request: _prayerWithVisibility(entry.key),
            isMine: false,
          ),
        ),
      );

      for (final label in labels.values) {
        expect(
          find.text(label),
          label == entry.value ? findsOneWidget : findsNothing,
          reason: '${entry.key.name} shows $label',
        );
      }
    }
  });

  testWidgets('care cards label every privacy level', (tester) async {
    const labels = {
      CarePrivacyLevel.pastoralOnly: 'Pastoral team only',
      CarePrivacyLevel.assignedTeam: 'Assigned care team',
      CarePrivacyLevel.adminRestricted: 'Restricted admins only',
    };
    expect(labels.keys, unorderedEquals(CarePrivacyLevel.values));

    for (final entry in labels.entries) {
      await tester.pumpWidget(
        _localizedApp(
          child: CareRequestCard(request: _careWithPrivacy(entry.key)),
        ),
      );

      for (final label in labels.values) {
        expect(
          find.text(label),
          label == entry.value ? findsOneWidget : findsNothing,
          reason: '${entry.key.name} shows $label',
        );
      }
    }
  });

  testWidgets(
    'prayer and care cards fit Spanish large text on a small screen',
    (tester) async {
      tester.view.physicalSize = const Size(320, 760);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      await tester.pumpWidget(
        _localizedApp(
          locale: const Locale('es'),
          textScaler: const TextScaler.linear(1.3),
          child: ListView(
            padding: const EdgeInsets.all(20),
            children: [
              PrayerRequestCard(
                request: _memberDuplicatePrayerRequest,
                isMine: true,
              ),
              const SizedBox(height: 12),
              CareRequestCard(request: _assignedCareRequest),
            ],
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Mías'), findsOneWidget);
      expect(find.text('Solo pastoral'), findsOneWidget);
      expect(find.byIcon(Icons.favorite_outline), findsNothing);
      expect(find.byIcon(Icons.volunteer_activism_outlined), findsNothing);
      expect(tester.takeException(), isNull);
    },
  );
}

Widget _localizedApp({
  required Widget child,
  Locale locale = const Locale('en'),
  TextScaler textScaler = TextScaler.noScaling,
}) {
  return ProviderScope(
    child: MaterialApp(
      locale: locale,
      localizationsDelegates: AppLocalizations.localizationsDelegates,
      supportedLocales: AppLocalizations.supportedLocales,
      theme: AppTheme.build(null, Brightness.light),
      builder: (context, appChild) => MediaQuery(
        data: MediaQuery.of(context).copyWith(textScaler: textScaler),
        child: appChild!,
      ),
      home: Scaffold(body: child),
    ),
  );
}

final _publicPrayerRequest = PrayerRequest(
  id: 'prayer_public_visibility',
  title: 'Prayer request',
  body: 'Please pray for our church family.',
  visibility: PrayerVisibility.public,
  groupId: null,
  status: PrayerStatus.approved,
  submitterName: 'Member',
  createdAt: DateTime.utc(2026, 1, 4),
  updatedAt: DateTime.utc(2026, 1, 4),
);

PrayerRequest _prayerWithVisibility(PrayerVisibility visibility) {
  return PrayerRequest(
    id: 'prayer_${visibility.name}',
    title: 'Prayer request',
    body: 'Please pray for this need.',
    visibility: visibility,
    groupId: visibility == PrayerVisibility.group ? 'group-1' : null,
    status: PrayerStatus.approved,
    submitterName: 'Member',
    createdAt: DateTime.utc(2026, 1, 4),
    updatedAt: DateTime.utc(2026, 1, 4),
  );
}

final _memberDuplicatePrayerRequest = PrayerRequest(
  id: 'prayer_duplicate',
  title: 'Member copy',
  body: 'Please keep the member-visible version.',
  visibility: PrayerVisibility.members,
  groupId: null,
  status: PrayerStatus.pending,
  submitterName: 'Member',
  createdAt: DateTime.utc(2026, 1, 4),
  updatedAt: DateTime.utc(2026, 1, 4),
);

final _publicDuplicatePrayerRequest = PrayerRequest(
  id: 'prayer_duplicate',
  title: 'Public copy',
  body: 'The public stream should not overwrite the member copy.',
  visibility: PrayerVisibility.public,
  groupId: null,
  status: PrayerStatus.approved,
  submitterName: 'Member',
  createdAt: DateTime.utc(2026, 1, 4),
  updatedAt: DateTime.utc(2026, 1, 4),
);

CareRequest _careWithPrivacy(CarePrivacyLevel privacyLevel) {
  return CareRequest(
    id: 'care_${privacyLevel.name}',
    userId: 'member_1',
    memberDisplayName: 'Member',
    memberEmail: 'member@example.com',
    title: 'Pastoral care',
    body: 'A care request summary.',
    status: CareRequestStatus.submitted,
    privacyLevel: privacyLevel,
    assigneeName: '',
    nextFollowUpAt: null,
    createdAt: DateTime.utc(2026, 1, 4),
    updatedAt: DateTime.utc(2026, 1, 4),
  );
}

final _assignedCareRequest = CareRequest(
  id: 'care_assigned',
  userId: 'member_1',
  memberDisplayName: 'Member',
  memberEmail: 'member@example.com',
  title: 'Acompañamiento pastoral para nuestra familia',
  body: 'Nos gustaría conversar con el equipo pastoral durante esta semana.',
  status: CareRequestStatus.inProgress,
  privacyLevel: CarePrivacyLevel.pastoralOnly,
  assigneeName: 'Equipo de acompañamiento pastoral',
  nextFollowUpAt: DateTime.utc(2026, 11, 8),
  createdAt: DateTime.utc(2026, 11, 1),
  updatedAt: DateTime.utc(2026, 11, 2),
);

const _memberSession = MemberSession(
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
