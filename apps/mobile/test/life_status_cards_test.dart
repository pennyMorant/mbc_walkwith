import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/features/life/domain/care_request.dart';
import 'package:mbc_walkwith/features/life/domain/prayer_request.dart';
import 'package:mbc_walkwith/features/life/domain/serving_assignment.dart';
import 'package:mbc_walkwith/features/life/presentation/widgets/care_request_card.dart';
import 'package:mbc_walkwith/features/life/presentation/widgets/prayer_request_card.dart';
import 'package:mbc_walkwith/features/life/presentation/widgets/serving_assignment_card.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:mbc_walkwith/theme/app_theme.dart';

void main() {
  testWidgets('prayer card labels every status', (tester) async {
    const labels = {
      PrayerStatus.pending: 'Pending',
      PrayerStatus.approved: 'Approved',
      PrayerStatus.hidden: 'Hidden',
      PrayerStatus.archived: 'Archived',
    };
    expect(labels.keys, unorderedEquals(PrayerStatus.values));

    for (final entry in labels.entries) {
      await tester.pumpWidget(
        _localizedApp(
          child: PrayerRequestCard(
            request: _prayerRequest(entry.key),
            isMine: true,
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

  testWidgets('care card labels every status', (tester) async {
    const labels = {
      CareRequestStatus.submitted: 'Submitted',
      CareRequestStatus.assigned: 'Assigned',
      CareRequestStatus.inProgress: 'In progress',
      CareRequestStatus.resolved: 'Resolved',
      CareRequestStatus.archived: 'Archived',
    };
    expect(labels.keys, unorderedEquals(CareRequestStatus.values));

    for (final entry in labels.entries) {
      await tester.pumpWidget(
        _localizedApp(child: CareRequestCard(request: _careRequest(entry.key))),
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

  testWidgets('serving card labels scheduled assignments explicitly', (
    tester,
  ) async {
    await tester.pumpWidget(
      _localizedApp(
        child: ServingAssignmentCard(
          assignment: _scheduledServingAssignment,
          onConfirm: () {},
          onLeave: () {},
        ),
      ),
    );

    expect(find.text('Scheduled'), findsOneWidget);
    expect(find.text('Unknown status'), findsNothing);
  });

  testWidgets('care follow-up date stays visible in Spanish', (tester) async {
    await tester.pumpWidget(
      _localizedApp(
        locale: const Locale('es'),
        child: CareRequestCard(request: _careRequestWithFollowUp),
      ),
    );

    expect(find.textContaining('Próximo seguimiento'), findsOneWidget);
    expect(find.textContaining('10'), findsOneWidget);
  });
}

Widget _localizedApp({required Widget child, Locale? locale}) {
  return MaterialApp(
    locale: locale,
    localizationsDelegates: AppLocalizations.localizationsDelegates,
    supportedLocales: AppLocalizations.supportedLocales,
    theme: AppTheme.build(null, Brightness.light),
    home: Scaffold(body: child),
  );
}

PrayerRequest _prayerRequest(PrayerStatus status) {
  return PrayerRequest(
    id: 'prayer_${status.name}',
    title: 'Prayer request',
    body: 'Please pray for this family.',
    visibility: PrayerVisibility.private,
    groupId: null,
    status: status,
    submitterName: 'Member',
    createdAt: DateTime.utc(2026, 1, 4),
    updatedAt: DateTime.utc(2026, 1, 4),
  );
}

CareRequest _careRequest(CareRequestStatus status) {
  return CareRequest(
    id: 'care_${status.name}',
    userId: 'member_1',
    memberDisplayName: 'Member',
    memberEmail: 'member@example.com',
    title: 'Pastoral care',
    body: 'A pastoral care note.',
    status: status,
    privacyLevel: CarePrivacyLevel.pastoralOnly,
    assigneeName: '',
    nextFollowUpAt: null,
    createdAt: DateTime.utc(2026, 1, 4),
    updatedAt: DateTime.utc(2026, 1, 4),
  );
}

final _careRequestWithFollowUp = CareRequest(
  id: 'care_follow_up_status',
  userId: 'member_1',
  memberDisplayName: 'Member',
  memberEmail: 'member@example.com',
  title: 'Pastoral care',
  body: 'A pastoral care note.',
  status: CareRequestStatus.assigned,
  privacyLevel: CarePrivacyLevel.pastoralOnly,
  assigneeName: 'Pastor',
  nextFollowUpAt: DateTime.utc(2026, 7, 10),
  createdAt: DateTime.utc(2026, 1, 4),
  updatedAt: DateTime.utc(2026, 1, 4),
);

final _scheduledServingAssignment = ServingAssignment(
  id: 'serving_scheduled_status',
  teamName: 'Hospitality',
  roleName: 'Usher',
  title: 'Sunday welcome',
  startsAt: DateTime.utc(2026, 1, 4, 17),
  endsAt: null,
  location: 'Sanctuary',
  status: ServingAssignmentStatus.scheduled,
  note: '',
  responseNote: '',
);
