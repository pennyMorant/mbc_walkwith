import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_client.dart';
import 'package:mbc_walkwith/core/config/app_config.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/features/mine/application/member_profile_actions.dart';
import 'package:mbc_walkwith/features/mine/domain/member_profile_changes.dart';

import 'member_session_repository_fakes.dart';
import 'member_session_test_support.dart';

void main() {
  late _RecordingProfileRepository repository;
  late LocalAppErrorReporter reporter;
  late ProviderContainer container;

  setUp(() {
    repository = _RecordingProfileRepository();
    reporter = LocalAppErrorReporter(logToConsole: false);
    container = ProviderContainer.test(
      overrides: [
        appErrorReporterProvider.overrideWithValue(reporter),
        memberSessionRepositoryProvider.overrideWithValue(repository),
        memberSessionOverride(_session),
      ],
    );
  });

  final loaded = MemberProfileFormValues.fromProfile(_session.member);

  MemberProfileFormValues edit({
    String? displayName,
    String? baptizedYear,
    String? joinedChurchAt,
  }) {
    return MemberProfileFormValues(
      memberId: loaded.memberId,
      displayName: displayName ?? loaded.displayName,
      phone: loaded.phone,
      address: loaded.address,
      faithStartYear: loaded.faithStartYear,
      baptizedYear: baptizedYear ?? loaded.baptizedYear,
      joinedChurchAt: joinedChurchAt ?? loaded.joinedChurchAt,
      emergencyContactName: loaded.emergencyContactName,
      emergencyContactPhone: loaded.emergencyContactPhone,
    );
  }

  Future<MemberProfile> save(MemberProfileFormValues edited) {
    return container
        .read(memberProfileActionsProvider)
        .save(loaded: loaded, edited: edited);
  }

  test('a blank name is refused and nothing is sent', () async {
    await expectLater(
      save(edit(displayName: '   ')),
      throwsA(isA<MemberProfileNameRequired>()),
    );

    expect(repository.sent, isEmpty);
    expect(reporter.recentReports, isEmpty);
  });

  test('a year or date the contract does not take is refused and nothing is '
      'sent', () async {
    await expectLater(
      save(edit(baptizedYear: '1899')),
      throwsA(isA<MemberProfileDateInvalid>()),
    );
    await expectLater(
      save(edit(joinedChurchAt: '2025-02-29')),
      throwsA(isA<MemberProfileDateInvalid>()),
    );

    expect(repository.sent, isEmpty);
    expect(reporter.recentReports, isEmpty);
  });

  test('checked edits are sent as request values', () async {
    await save(edit(displayName: ' Synthetic Member ', baptizedYear: '2003'));

    expect(repository.sent, [
      {
        MemberProfileField.displayName: ' Synthetic Member ',
        MemberProfileField.baptizedYear: 2003,
      },
    ]);
  });
}

class _RecordingProfileRepository extends MemberSessionRepository {
  _RecordingProfileRepository()
    : super(
        errorReporter: LocalAppErrorReporter(logToConsole: false),
        apiClient: ApiClient(
          config: const AppConfig(
            apiBaseUrl: 'http://localhost:3020/v1',
            useMockRemoteData: true,
          ),
        ),
        storage: MemberSessionStorage(FakeSessionStore()),
      );

  final List<Map<MemberProfileField, Object?>> sent = [];

  @override
  Future<MemberSession> updateProfile(
    MemberSession session,
    Map<MemberProfileField, Object?> changes,
  ) async {
    sent.add(changes);
    return session;
  }
}

const _session = MemberSession(
  accessToken: 'member-token',
  member: MemberProfile(
    id: 'member-1',
    email: 'member@example.com',
    displayName: 'Original Member',
    roles: ['member'],
    appLocale: 'en',
    fellowshipGroupId: null,
    notificationSettings: MemberNotificationSettings.defaults,
  ),
);
