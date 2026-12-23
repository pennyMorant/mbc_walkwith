import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../../core/storage/shared_preferences_provider.dart';
import 'reading_plan_repository_contract.dart';

class PendingReadingPlanCheckin {
  const PendingReadingPlanCheckin({
    required this.assignmentId,
    required this.dayId,
    required this.status,
    required this.note,
    required this.queuedAt,
  });

  factory PendingReadingPlanCheckin.fromJson(Map<String, Object?> json) {
    return PendingReadingPlanCheckin(
      assignmentId: (json['assignmentId'] ?? '').toString(),
      dayId: (json['dayId'] ?? '').toString(),
      status: (json['status'] ?? 'completed').toString(),
      note: (json['note'] ?? '').toString(),
      queuedAt:
          DateTime.tryParse((json['queuedAt'] ?? '').toString()) ??
          DateTime.fromMillisecondsSinceEpoch(0, isUtc: true),
    );
  }

  final String assignmentId;
  final String dayId;
  final String status;
  final String note;
  final DateTime queuedAt;

  String get key => '$assignmentId::$dayId';

  Map<String, Object?> toJson() => {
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
          if (parsed.assignmentId.isNotEmpty && parsed.dayId.isNotEmpty) {
            items.add(parsed);
          }
        }
      }
      return items;
    } catch (_) {
      return const <PendingReadingPlanCheckin>[];
    }
  }

  bool isDayPendingCompleted(String assignmentId, String dayId) {
    for (final item in pendingEntries()) {
      if (item.assignmentId == assignmentId &&
          item.dayId == dayId &&
          item.status == 'completed') {
        return true;
      }
    }
    return false;
  }

  Future<void> enqueue({
    required String assignmentId,
    required String dayId,
    String status = 'completed',
    String note = '',
  }) async {
    final map = <String, PendingReadingPlanCheckin>{
      for (final entry in pendingEntries()) entry.key: entry,
    };
    final next = PendingReadingPlanCheckin(
      assignmentId: assignmentId,
      dayId: dayId,
      status: status,
      note: note,
      queuedAt: DateTime.now().toUtc(),
    );
    map[next.key] = next;
    await _save(map.values.toList(growable: false));
  }

  Future<void> remove(String assignmentId, String dayId) async {
    final remaining = pendingEntries()
        .where(
          (entry) =>
              !(entry.assignmentId == assignmentId && entry.dayId == dayId),
        )
        .toList(growable: false);
    await _save(remaining);
  }

  Future<int> flush({
    required ReadingPlanRepository repository,
    required ReadingPlanIdentity identity,
  }) async {
    final entries = pendingEntries();
    if (entries.isEmpty) {
      return 0;
    }
    final remaining = <PendingReadingPlanCheckin>[];
    var flushedCount = 0;
    for (final entry in entries) {
      try {
        await repository.updateDayProgress(
          assignmentId: entry.assignmentId,
          dayId: entry.dayId,
          status: entry.status,
          note: entry.note,
          identity: identity,
        );
        flushedCount++;
      } catch (_) {
        remaining.add(entry);
      }
    }
    await _save(remaining);
    return flushedCount;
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
