import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../../core/storage/shared_preferences_provider.dart';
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

  factory PendingReadingPlanCheckin.fromJson(Map<String, Object?> json) {
    return PendingReadingPlanCheckin(
      accountKey: (json['accountKey'] ?? '').toString(),
      assignmentId: (json['assignmentId'] ?? '').toString(),
      dayId: (json['dayId'] ?? '').toString(),
      status: (json['status'] ?? 'completed').toString(),
      note: (json['note'] ?? '').toString(),
      queuedAt:
          DateTime.tryParse((json['queuedAt'] ?? '').toString()) ??
          DateTime.fromMillisecondsSinceEpoch(0, isUtc: true),
    );
  }

  final String accountKey;
  final String assignmentId;
  final String dayId;
  final String status;
  final String note;
  final DateTime queuedAt;

  String get key => '$accountKey::$assignmentId::$dayId';

  Map<String, Object?> toJson() => {
    'accountKey': accountKey,
    'assignmentId': assignmentId,
    'dayId': dayId,
    'status': status,
    'note': note,
    'queuedAt': queuedAt.toUtc().toIso8601String(),
  };
}

class ReadingPlanCheckinQueue {
  ReadingPlanCheckinQueue({SharedPreferences? preferences})
    : _preferences = preferences;

  static const storageKey = 'reading_plan_pending_checkins_v1';

  final SharedPreferences? _preferences;
  String? _memoryRaw;

  List<PendingReadingPlanCheckin> pendingEntries() {
    final raw = _preferences?.getString(storageKey) ?? _memoryRaw;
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
          final parsed = PendingReadingPlanCheckin.fromJson(
            entry.map((k, v) => MapEntry(k.toString(), v)),
          );
          if (parsed.accountKey.isNotEmpty &&
              parsed.assignmentId.isNotEmpty &&
              parsed.dayId.isNotEmpty) {
            items.add(parsed);
          }
        }
      }
      return items;
    } catch (_) {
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
          item.status == 'completed') {
        return true;
      }
    }
    return false;
  }

  Future<void> enqueue({
    required String accountKey,
    required String assignmentId,
    required String dayId,
    String status = 'completed',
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
    final key = PendingReadingPlanCheckin(
      accountKey: accountKey,
      assignmentId: assignmentId,
      dayId: dayId,
      status: '',
      note: '',
      queuedAt: DateTime.utc(0),
    ).key;
    await _removeKeys({key});
  }

  /// Sends [accountKey]'s queued check-ins with that account's [identity].
  /// Other accounts' entries stay queued; entries that fail stay for the next
  /// attempt. Returns how many were sent.
  Future<int> flush({
    required String accountKey,
    required ReadingPlanRepository repository,
    required ReadingPlanIdentity identity,
  }) async {
    final entries = pendingEntries()
        .where((entry) => entry.accountKey == accountKey)
        .toList(growable: false);
    final sentKeys = <String>{};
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
      } catch (_) {
        // Stays queued.
      }
    }
    await _removeKeys(sentKeys);
    return sentKeys.length;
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
      _memoryRaw = null;
      await _preferences?.remove(storageKey);
      return;
    }
    final encoded = jsonEncode(
      entries.map((e) => e.toJson()).toList(growable: false),
    );
    _memoryRaw = encoded;
    await _preferences?.setString(storageKey, encoded);
  }
}

final readingPlanCheckinQueueProvider = Provider<ReadingPlanCheckinQueue>((
  ref,
) {
  try {
    return ReadingPlanCheckinQueue(
      preferences: ref.watch(sharedPreferencesProvider),
    );
  } catch (_) {
    return ReadingPlanCheckinQueue();
  }
});
