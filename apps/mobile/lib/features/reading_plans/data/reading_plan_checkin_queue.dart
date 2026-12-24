import 'dart:async';
import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../../core/api/api_error.dart';
import '../../../core/diagnostics/app_error_reporter.dart';
import '../../../core/diagnostics/unexpected_error_reporting.dart';
import '../../../core/storage/shared_preferences_provider.dart';
import '../domain/reading_plan.dart';
import 'dto/reading_plan_assignment_dto.dart';
import 'reading_plan_checkin_outcome.dart';
import 'reading_plan_repository_contract.dart';

export 'reading_plan_checkin_outcome.dart';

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
  ReadingPlanCheckinQueue({
    required SharedPreferences preferences,
    required AppErrorReporter errorReporter,
  }) : _preferences = preferences,
       _errorReporter = errorReporter;

  static const storageKey = 'reading_plan_pending_checkins_v1';

  final SharedPreferences _preferences;
  final AppErrorReporter _errorReporter;
  // Synchronous, so what follows the queue is current once a write returns.
  final _changes = StreamController<void>.broadcast(sync: true);

  /// Fires after every write: a check-in queued, sent, or dropped. Screens
  /// follow it through `queuedReadingPlanDaysProvider` rather than reading
  /// the stored queue once.
  Stream<void> get changes => _changes.stream;

  void dispose() {
    unawaited(_changes.close());
  }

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
  /// server accepts it, already has it
  /// ([isReadingPlanCheckinAlreadyRecorded]) or rejects it for good
  /// ([isFinalReadingPlanCheckinRejection]); any other failure keeps it for
  /// the next attempt. A failure that is not the server's answer or the
  /// network is reported as well.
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
      } on ApiError catch (error) {
        if (isReadingPlanCheckinAlreadyRecorded(error, entry.status)) {
          sentKeys.add(entry.key);
        } else if (isFinalReadingPlanCheckinRejection(error)) {
          rejected.add(entry);
        }
        // Any other answer, or none, may pass later and stays queued.
      } catch (error, stack) {
        // A response that breaks the contract, or a failure in the App. The
        // server may not have the day, so it stays queued, and the failure
        // is reported rather than resent in silence.
        _errorReporter.reportUnlessExpected(
          error,
          stack,
          context: 'sending a queued reading plan check-in',
        );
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
    } else {
      final encoded = jsonEncode(
        entries.map((e) => e.toJson()).toList(growable: false),
      );
      await _preferences.setString(storageKey, encoded);
    }
    if (!_changes.isClosed) {
      _changes.add(null);
    }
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

final readingPlanCheckinQueueProvider = Provider<ReadingPlanCheckinQueue>((
  ref,
) {
  final queue = ReadingPlanCheckinQueue(
    preferences: ref.watch(sharedPreferencesProvider),
    errorReporter: ref.watch(appErrorReporterProvider),
  );
  ref.onDispose(queue.dispose);
  return queue;
});
