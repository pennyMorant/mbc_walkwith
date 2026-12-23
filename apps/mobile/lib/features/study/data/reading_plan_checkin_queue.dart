import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../../core/api/api_error.dart';
import '../../../core/storage/shared_preferences_provider.dart';
import '../domain/reading_plan.dart';
import 'dto/reading_plan_assignment_dto.dart';
import 'reading_plan_repository_contract.dart';

/// A day check-in that could not be sent yet. It belongs to the account that
/// made it and is only ever sent with that account's identity.
class PendingReadingPlanCheckin {
  const PendingReadingPlanCheckin({
    required this.accountKey,
    required this.assignmentId,
    required this.dayId,
    required this.status,
    required this.note,
    required this.queuedAt,
  });

  /// Throws [FormatException] when the stored status is not a wire value of
  /// `readingPlanDayProgressStatusSchema`.
  factory PendingReadingPlanCheckin.fromJson(Map<String, Object?> json) {
    return PendingReadingPlanCheckin(
      accountKey: (json['accountKey'] ?? '').toString(),
      assignmentId: (json['assignmentId'] ?? '').toString(),
      dayId: (json['dayId'] ?? '').toString(),
      status: readingPlanDayProgressStatusWire.read(json, 'status'),
      note: (json['note'] ?? '').toString(),
      queuedAt:
          DateTime.tryParse((json['queuedAt'] ?? '').toString()) ??
          DateTime.fromMillisecondsSinceEpoch(0, isUtc: true),
    );
  }

  final String accountKey;
  final String assignmentId;
  final String dayId;
  final ReadingPlanDayProgressStatus status;
  final String note;
  final DateTime queuedAt;

  String get key => _checkinKey(accountKey, assignmentId, dayId);

  Map<String, Object?> toJson() => {
    'accountKey': accountKey,
    'assignmentId': assignmentId,
    'dayId': dayId,
    'status': readingPlanDayProgressStatusWire.wireName(status),
    'note': note,
    'queuedAt': queuedAt.toUtc().toIso8601String(),
  };
}

class ReadingPlanCheckinQueue {
  ReadingPlanCheckinQueue({required SharedPreferences preferences})
    : _preferences = preferences;

  static const storageKey = 'reading_plan_pending_checkins_v1';

  final SharedPreferences _preferences;

  List<PendingReadingPlanCheckin> pendingEntries() {
    final raw = _preferences.getString(storageKey);
    if (raw == null || raw.isEmpty) {
      return const <PendingReadingPlanCheckin>[];
    }
    try {
      final decoded = jsonDecode(raw);
      if (decoded is! List) {
        return const <PendingReadingPlanCheckin>[];
      }
      final items = <PendingReadingPlanCheckin>[];
      for (final entry in decoded) {
        if (entry is Map) {
          final parsed = _readEntry(
            entry.map((k, v) => MapEntry(k.toString(), v)),
          );
          if (parsed != null &&
              parsed.accountKey.isNotEmpty &&
              parsed.assignmentId.isNotEmpty &&
              parsed.dayId.isNotEmpty) {
            items.add(parsed);
          }
        }
      }
      return items;
    } on FormatException {
      // Only a damaged value fails to decode. It cannot be recovered, and the
      // next enqueue or flush replaces it.
      return const <PendingReadingPlanCheckin>[];
    }
  }

  bool isDayPendingCompleted({
    required String accountKey,
    required String assignmentId,
    required String dayId,
  }) {
    for (final item in pendingEntries()) {
      if (item.accountKey == accountKey &&
          item.assignmentId == assignmentId &&
          item.dayId == dayId &&
          item.status == ReadingPlanDayProgressStatus.completed) {
        return true;
      }
    }
    return false;
  }

  Future<void> enqueue({
    required String accountKey,
    required String assignmentId,
    required String dayId,
    ReadingPlanDayProgressStatus status =
        ReadingPlanDayProgressStatus.completed,
    String note = '',
  }) async {
    final map = <String, PendingReadingPlanCheckin>{
      for (final entry in pendingEntries()) entry.key: entry,
    };
    final next = PendingReadingPlanCheckin(
      accountKey: accountKey,
      assignmentId: assignmentId,
      dayId: dayId,
      status: status,
      note: note,
      queuedAt: DateTime.now().toUtc(),
    );
    map[next.key] = next;
    await _save(map.values.toList(growable: false));
  }

  Future<void> remove({
    required String accountKey,
    required String assignmentId,
    required String dayId,
  }) async {
    await _removeKeys({_checkinKey(accountKey, assignmentId, dayId)});
  }

  /// Sends [accountKey]'s queued check-ins with that account's [identity].
  /// Other accounts' entries stay queued. An entry leaves the queue when the
  /// server accepts it or rejects it for good
  /// ([isFinalReadingPlanCheckinRejection]); any other failure keeps it for
  /// the next attempt.
  Future<ReadingPlanCheckinFlushResult> flush({
    required String accountKey,
    required ReadingPlanRepository repository,
    required ReadingPlanIdentity identity,
  }) async {
    final entries = pendingEntries()
        .where((entry) => entry.accountKey == accountKey)
        .toList(growable: false);
    final sentKeys = <String>{};
    final rejected = <PendingReadingPlanCheckin>[];
    for (final entry in entries) {
      try {
        await repository.updateDayProgress(
          assignmentId: entry.assignmentId,
          dayId: entry.dayId,
          status: entry.status,
          note: entry.note,
          identity: identity,
        );
        sentKeys.add(entry.key);
      } catch (error) {
        if (isFinalReadingPlanCheckinRejection(error)) {
          rejected.add(entry);
        }
        // Anything else stays queued.
      }
    }
    await _removeKeys({...sentKeys, ...rejected.map((entry) => entry.key)});
    return ReadingPlanCheckinFlushResult(
      sentCount: sentKeys.length,
      rejected: rejected,
    );
  }

  /// Re-reads the queue before writing so entries queued while a flush was
  /// running are kept.
  Future<void> _removeKeys(Set<String> keys) async {
    if (keys.isEmpty) {
      return;
    }
    await _save(
      pendingEntries()
          .where((entry) => !keys.contains(entry.key))
          .toList(growable: false),
    );
  }

  Future<void> _save(List<PendingReadingPlanCheckin> entries) async {
    if (entries.isEmpty) {
      await _preferences.remove(storageKey);
      return;
    }
    final encoded = jsonEncode(
      entries.map((e) => e.toJson()).toList(growable: false),
    );
    await _preferences.setString(storageKey, encoded);
  }
}

String _checkinKey(String accountKey, String assignmentId, String dayId) =>
    '$accountKey::$assignmentId::$dayId';

/// The queue stores only what this code wrote, so an entry whose status is
/// not a contract value is damaged. It is dropped on its own; the other
/// entries stay queued.
PendingReadingPlanCheckin? _readEntry(Map<String, Object?> json) {
  try {
    return PendingReadingPlanCheckin.fromJson(json);
  } on FormatException {
    return null;
  }
}

/// What one [ReadingPlanCheckinQueue.flush] did with an account's check-ins.
class ReadingPlanCheckinFlushResult {
  const ReadingPlanCheckinFlushResult({
    this.sentCount = 0,
    this.rejected = const <PendingReadingPlanCheckin>[],
  });

  /// Check-ins the server accepted.
  final int sentCount;

  /// Check-ins the server rejected for good. They have left the queue, so
  /// their days show the server's state again.
  final List<PendingReadingPlanCheckin> rejected;
}

/// Whether the server rejected a reading plan check-in for good, so sending
/// it again cannot succeed: the assignment, plan or day is gone (not found),
/// the request is invalid, this identity may not use the plan, or the plan or
/// assignment no longer takes progress (state conflict: paused, completed,
/// abandoned or archived).
///
/// Everything else may pass on a later attempt and keeps the check-in queued:
/// no response, 408, 429, 5xx, errors the server marks retryable, an expired
/// sign-in, a request that reached the server without an identity, and
/// errors that are not an [ApiError].
bool isFinalReadingPlanCheckinRejection(Object error) {
  if (error is! ApiError) {
    return false;
  }
  final statusCode = error.statusCode;
  if (statusCode == null ||
      statusCode == 408 ||
      statusCode == 429 ||
      statusCode >= 500 ||
      (error.retryable ?? false) ||
      error.isAuthenticationRequired ||
      error.hasCode(const {'reading_plan_user_required'})) {
    return false;
  }
  return error.isNotFound ||
      error.isValidationFailure ||
      error.isPermissionDenied ||
      error.isStateConflict;
}

final readingPlanCheckinQueueProvider = Provider<ReadingPlanCheckinQueue>(
  (ref) => ReadingPlanCheckinQueue(
    preferences: ref.watch(sharedPreferencesProvider),
  ),
);
