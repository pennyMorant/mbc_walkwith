import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/features/care/data/care_repository.dart';
import 'package:mbc_walkwith/features/care/domain/care_request.dart';
import 'package:mbc_walkwith/features/newcomers/data/newcomer_repository.dart';
import 'package:mbc_walkwith/features/newcomers/domain/newcomer_submission.dart';
import 'package:mbc_walkwith/features/prayer/data/prayer_repository.dart';
import 'package:mbc_walkwith/features/prayer/domain/prayer_request.dart';

/// A send that got no answer: the backend may or may not have made it.
const noAnswer = ApiError(
  message: 'Connection timed out.',
  code: ApiError.networkRequestFailedCode,
  category: ApiErrorCategory.network,
);

/// The backend's refusal of a submission id already sent with other
/// details.
const alreadySentConflict = ApiError(
  message: 'This form was already sent with other details.',
  statusCode: 409,
  code: ApiError.idempotencyConflictCode,
  category: ApiErrorCategory.stateConflict,
  nextAction: 'refresh',
);

/// Keeps each provider alive and waits until all of them have loaded.
Future<void> watchAll(
  ProviderContainer container,
  List<FutureProvider<Object?>> providers,
) async {
  await Future.wait([
    for (final provider in providers)
      container.listen(provider.future, (_, _) {}).read(),
  ]);
}

/// A page with one button that opens a form sheet with [open].
Widget sheetLauncher(void Function(BuildContext context) open) {
  return Scaffold(
    body: Builder(
      builder: (context) => Center(
        child: TextButton(
          onPressed: () => open(context),
          child: const Text('Open form'),
        ),
      ),
    ),
  );
}

/// Taps the sheet's submit button labelled [label] and lets it finish.
Future<void> submitSheet(WidgetTester tester, String label) async {
  final button = find.text(label);
  await tester.ensureVisible(button);
  await tester.tap(button);
  await tester.pumpAndSettle();
}

/// Closes an open form sheet without submitting it, as a tap above it does.
Future<void> closeSheet(WidgetTester tester) async {
  await tester.tapAt(const Offset(20, 20));
  await tester.pumpAndSettle();
}

/// Records each prayer request's submission id; fails a send for each of
/// [failures], in order, and reads count each list read.
class RecordingPrayerRepository extends MockPrayerRepository {
  final sentIds = <String>[];
  final failures = <Object>[];
  final Map<String, int> reads = {'public': 0, 'member': 0};

  @override
  Future<List<PrayerRequest>> fetchPublicRequests() {
    reads.update('public', (count) => count + 1);
    return super.fetchPublicRequests();
  }

  @override
  Future<List<PrayerRequest>> fetchMemberRequests(MemberSession session) {
    reads.update('member', (count) => count + 1);
    return super.fetchMemberRequests(session);
  }

  @override
  Future<PrayerRequest> submitRequest({
    required String clientRequestId,
    required String title,
    required String body,
    required PrayerVisibility visibility,
    String? submitterName,
    MemberSession? session,
  }) {
    sentIds.add(clientRequestId);
    if (failures.isNotEmpty) {
      throw failures.removeAt(0);
    }
    return super.submitRequest(
      clientRequestId: clientRequestId,
      title: title,
      body: body,
      visibility: visibility,
      submitterName: submitterName,
      session: session,
    );
  }
}

/// Records each care request's submission id; fails a send for each of
/// [failures], in order, and counts the member's list reads.
class RecordingCareRepository extends MockCareRepository {
  final sentIds = <String>[];
  final failures = <Object>[];
  int reads = 0;

  @override
  Future<List<CareRequest>> fetchMine(MemberSession session) {
    reads += 1;
    return super.fetchMine(session);
  }

  @override
  Future<CareRequest> submitRequest({
    required MemberSession session,
    required String clientRequestId,
    required String title,
    required String body,
    required CarePrivacyLevel privacyLevel,
  }) {
    sentIds.add(clientRequestId);
    if (failures.isNotEmpty) {
      throw failures.removeAt(0);
    }
    return super.submitRequest(
      session: session,
      clientRequestId: clientRequestId,
      title: title,
      body: body,
      privacyLevel: privacyLevel,
    );
  }
}

/// Records each newcomer form's submission id and fails a send for each of
/// [failures], in order.
class RecordingNewcomerRepository extends MockNewcomerRepository {
  final sentIds = <String>[];
  final failures = <Object>[];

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
    sentIds.add(clientRequestId);
    if (failures.isNotEmpty) {
      throw failures.removeAt(0);
    }
    return super.submitNewcomer(
      identity: identity,
      clientRequestId: clientRequestId,
      displayName: displayName,
      preferredLanguage: preferredLanguage,
      email: email,
      phone: phone,
      interest: interest,
    );
  }
}
