import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../../core/storage/shared_preferences_provider.dart';

final pushTapReadQueueProvider = Provider<PushTapReadQueue>(
  (ref) => PushTapReadQueue(preferences: ref.watch(sharedPreferencesProvider)),
);

typedef _QueuedRead = ({String accountKey, String itemId, DateTime queuedAt});

/// The backend read marks of tapped member pushes that got no answer, kept
/// on the device, as the local push inbox is, under the account each push
/// was sent to (`member:<id>`, the `localAccountKeyFor` format).
///
/// They outlive the App process: `PushTapReads.sendQueued` sends an
/// account's marks before that member's next inbox sync, only with that
/// member's session. Other accounts' marks stay until their own member
/// syncs, or until they are older than [maxAge].
class PushTapReadQueue {
  PushTapReadQueue({
    required SharedPreferences preferences,
    DateTime Function()? now,
  }) : _preferences = preferences,
       _now = now ?? _utcNow;

  static const storageKey = 'push_tap_read_queue_v1';

  /// How long a mark waits for its member's next inbox sync before it is
  /// dropped unsent. A member who has not opened the inbox on this device
  /// for a month reads it there, and a member who never signs in here again
  /// leaves nothing behind for good.
  static const maxAge = Duration(days: 30);

  final SharedPreferences _preferences;
  final DateTime Function() _now;

  /// The items queued for [accountKey], oldest first, without those older
  /// than [maxAge].
  List<String> itemIds(String accountKey) => [
    for (final entry in _fresh(_read()))
      if (entry.accountKey == accountKey) entry.itemId,
  ];

  /// Queues [itemId] for [accountKey]. A mark already queued keeps its age:
  /// [maxAge] counts from the tap.
  Future<void> add(String accountKey, String itemId) async {
    final entries = _read();
    if (entries.any((entry) => _matches(entry, accountKey, itemId))) {
      return;
    }
    await _write([
      ...entries,
      (accountKey: accountKey, itemId: itemId, queuedAt: _now()),
    ]);
  }

  /// Removes [itemId] from [accountKey]'s queue: the backend took the mark
  /// or refused it. Nothing is written when it was not queued.
  Future<void> remove(String accountKey, String itemId) async {
    final entries = _read();
    if (!entries.any((entry) => _matches(entry, accountKey, itemId))) {
      return;
    }
    await _write([
      for (final entry in entries)
        if (!_matches(entry, accountKey, itemId)) entry,
    ]);
  }

  /// Deletes the marks of every account older than [maxAge].
  Future<void> dropExpired() async {
    final entries = _read();
    if (_fresh(entries).length != entries.length) {
      await _write(entries);
    }
  }

  bool _matches(_QueuedRead entry, String accountKey, String itemId) =>
      entry.accountKey == accountKey && entry.itemId == itemId;

  List<_QueuedRead> _fresh(List<_QueuedRead> entries) {
    final oldest = _now().subtract(maxAge);
    return [
      for (final entry in entries)
        if (entry.queuedAt.isAfter(oldest)) entry,
    ];
  }

  List<_QueuedRead> _read() => [
    for (final raw in _preferences.getStringList(storageKey) ?? const [])
      ?_decode(raw),
  ];

  /// Writes [entries] without those older than [maxAge].
  Future<void> _write(List<_QueuedRead> entries) async {
    final fresh = _fresh(entries);
    if (fresh.isEmpty) {
      await _preferences.remove(storageKey);
      return;
    }
    await _preferences.setStringList(storageKey, [
      for (final entry in fresh)
        jsonEncode({
          'accountKey': entry.accountKey,
          'itemId': entry.itemId,
          'queuedAt': entry.queuedAt.toUtc().toIso8601String(),
        }),
    ]);
  }
}

DateTime _utcNow() => DateTime.now().toUtc();

_QueuedRead? _decode(String raw) {
  try {
    if (jsonDecode(raw)
        case {
          'accountKey': final String accountKey,
          'itemId': final String itemId,
          'queuedAt': final String queuedAt,
        }
        when accountKey.isNotEmpty && itemId.isNotEmpty) {
      return (
        accountKey: accountKey,
        itemId: itemId,
        queuedAt: DateTime.parse(queuedAt),
      );
    }
  } on FormatException {
    // Bad JSON or a bad date: a damaged entry is skipped so the others are
    // still sent, and the next write leaves it out.
  }
  return null;
}
